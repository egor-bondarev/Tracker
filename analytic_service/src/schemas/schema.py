from graphene import Boolean, Field, Int, List, ObjectType, Schema, String
from graphql import GraphQLError
from sqlalchemy import and_, func, or_, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload
from tracker_db.auth import hash_token
from src.models import models
from src.db import session

# Clients tell a missing or wrong token from other failures by this code.
UNAUTHENTICATED = 'UNAUTHENTICATED'


def current_user(info, db: Session) -> models.User:
    """The user whose token is in "Authorization: Bearer <token>"; an error otherwise."""
    authorization = info.context['request'].headers.get('authorization', '')
    scheme, _, token = authorization.partition(' ')
    token = token.strip()
    user = None
    if scheme.lower() == 'bearer' and token:
        user = db.query(models.User).filter(models.User.token_hash == hash_token(token)).first()
    if user is None:
        raise GraphQLError('Missing or invalid token.', extensions={'code': UNAUTHENTICATED})
    return user


def escape_like(text):
    """Treat %, _ and the escape character in user input as plain characters."""
    return text.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')


class User(ObjectType):
    id = Int()
    name = String()


class Category(ObjectType):
    id = Int()
    user_id = Int()
    name = String()
    archived = Boolean()
    # Filled by the categories query only; null on a task's category.
    task_count = Int()


class Task(ObjectType):
    id = Int()
    description = String()
    start_timestamp = String()
    finish_timestamp = String()
    duration = String()
    user_id = Int()
    category_id = Int()
    category = Field(Category)

    def resolve_duration(self, info):
        return models.format_duration(self.duration)


class Query(ObjectType):
    """Read-only analytics of the user whose token comes with the request.

    `ready` needs no token: deployment probes use it to check the database.
    """
    ready = Boolean()
    me = Field(User)
    tasks_in_period = List(Task, start_date=String(required=True), end_date=String(required=True),
                           search=String())
    categories = List(Category, include_archived=Boolean(default_value=False))

    def resolve_ready(self, info):
        db: Session = session.SessionLocal()
        try:
            db.execute(text('SELECT 1 FROM tasks LIMIT 1'))
        except SQLAlchemyError:
            raise GraphQLError('Database unavailable.') from None
        finally:
            db.close()
        return True

    def resolve_me(self, info):
        db: Session = session.SessionLocal()
        try:
            return current_user(info, db)
        finally:
            db.close()

    def resolve_tasks_in_period(self, info, start_date, end_date, search=None):
        """Tasks started in the period that finished in it or are still running.

        `search` keeps tasks whose description contains the text, ignoring case.
        """
        db: Session = session.SessionLocal()
        try:
            user = current_user(info, db)
            query = db.query(models.Task).filter(models.Task.user_id == user.id)
            if search and search.strip():
                query = query.filter(
                    models.Task.description.ilike(f'%{escape_like(search.strip())}%', escape='\\'))
            # The category is loaded eagerly: the session is closed before fields resolve.
            return query.options(joinedload(models.Task.category)).filter(
                models.Task.start_timestamp >= start_date,
                or_(
                    models.Task.finish_timestamp <= end_date,
                    and_(models.Task.finish_timestamp.is_(None),
                         models.Task.start_timestamp <= end_date),
                ),
            ).order_by(models.Task.start_timestamp, models.Task.id).all()
        finally:
            db.close()

    def resolve_categories(self, info, include_archived):
        db: Session = session.SessionLocal()
        try:
            user = current_user(info, db)
            query = db.query(models.Category, func.count(models.Task.id))\
                .outerjoin(models.Task, models.Task.category_id == models.Category.id)\
                .filter(models.Category.user_id == user.id).group_by(models.Category.id)
            if not include_archived:
                query = query.filter(models.Category.archived.is_(False))
            rows = query.order_by(func.lower(models.Category.name)).all()
            for category, count in rows:
                category.task_count = count
            return [category for category, _ in rows]
        finally:
            db.close()


schema = Schema(query=Query)

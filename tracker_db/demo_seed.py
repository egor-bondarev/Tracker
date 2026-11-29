"""Fill a local Tracker database with demo tasks for one demo user.

For development stacks only. Run inside the record service container:

    python -m tracker_db.demo_seed                 # user "demo", last 60 days
    python -m tracker_db.demo_seed --days 90 --replace

The user is created if missing (its token is printed once). Existing data of that
user is only replaced with --replace; other users are never touched. The data is
deterministic, so the same command always produces the same tasks.
"""

import argparse
import random
import sys
from datetime import date, datetime, time, timedelta

from sqlalchemy.exc import IntegrityError

from tracker_db.auth import generate_token, hash_token
from tracker_db.models import Category, Task, User

PROTECTED_USERS = {'owner'}

CATEGORIES = {
    'Работа': ['Отчёт для клиента', 'Созвон с командой', 'Правки макета', 'Почта и задачи',
               'Подготовка презентации', 'Ревью документа'],
    'Учёба': ['Курс по аналитике', 'Английский', 'Чтение статьи'],
    'Дом': ['Уборка', 'Готовка', 'Покупки'],
    'Спорт': ['Пробежка', 'Йога'],
}
WORKDAY_POOL = ['Работа', 'Работа', 'Работа', 'Учёба', 'Дом', None]
WEEKEND_POOL = ['Дом', 'Спорт', 'Учёба', None]
UNCATEGORIZED = ['Разное', 'Звонок']


def demo_tasks(days, today, seed=7):
    """(category or None, description, start, finish) for each day ending today."""
    rng = random.Random(seed)
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        weekend = day.weekday() >= 5
        start = datetime.combine(day, time(9)) + timedelta(minutes=rng.randrange(60))
        for _ in range(rng.randint(1, 2) if weekend else rng.randint(3, 5)):
            category = rng.choice(WEEKEND_POOL if weekend else WORKDAY_POOL)
            descriptions = CATEGORIES[category] if category else UNCATEGORIZED
            length = timedelta(minutes=15 + rng.randrange(150 if category == 'Работа' else 75))
            if start + length > datetime.combine(day, time(23, 59)):
                break
            yield category, rng.choice(descriptions), start, start + length
            start += length + timedelta(minutes=rng.randrange(40))


def seed(db, name, days, replace, today):
    if name in PROTECTED_USERS:
        raise SystemExit(f'Refusing to seed demo data for {name!r}.')
    user = db.query(User).filter(User.name == name).first()
    token = None
    if user is None:
        token = generate_token()
        user = User(name=name, token_hash=hash_token(token))
        db.add(user)
        db.flush()
    else:
        existing = db.query(Task).filter(Task.user_id == user.id).count() + \
            db.query(Category).filter(Category.user_id == user.id).count()
        if existing and not replace:
            raise SystemExit(f'User {name!r} already has data; pass --replace to recreate it.')
        db.query(Task).filter(Task.user_id == user.id).delete(synchronize_session=False)
        db.query(Category).filter(Category.user_id == user.id).delete(synchronize_session=False)

    categories = {}
    for category_name in CATEGORIES:
        category = Category(name=category_name, user_id=user.id)
        db.add(category)
        categories[category_name] = category
    db.flush()

    count = 0
    for category_name, description, start, finish in demo_tasks(days, today):
        db.add(Task(
            user_id=user.id, description=description, start_timestamp=start,
            finish_timestamp=finish,
            category_id=categories[category_name].id if category_name else None))
        count += 1
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise
    return token, count


def main(argv=None, session_factory=None):
    parser = argparse.ArgumentParser(prog='python -m tracker_db.demo_seed', description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--user', default='demo', help='demo user name (default: demo)')
    parser.add_argument('--days', type=int, default=60, help='days of tasks ending today')
    parser.add_argument('--replace', action='store_true', help="recreate the user's demo data")
    args = parser.parse_args(argv)
    if not 1 <= args.days <= 3660:
        parser.error('--days must be between 1 and 3660')

    if session_factory is None:
        from tracker_db.session import SessionLocal as session_factory
    db = session_factory()
    try:
        token, count = seed(db, args.user.strip(), args.days, args.replace, date.today())
    finally:
        db.close()
    print(f'Seeded {count} tasks in {len(CATEGORIES)} categories for {args.user!r}.', file=sys.stderr)
    if token:
        print(token)
    return 0


if __name__ == '__main__':
    sys.exit(main())

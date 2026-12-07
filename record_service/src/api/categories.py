''' Category endpoints. '''

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session
from src.api.auth import current_user
from src.api.errors import http_errors
from src.crud import category
from src.db import session
from src.models import models
from src.schemas import schemas

router = APIRouter()


@router.get('', response_model=list[schemas.CategoryResponse])
def list_categories(include_archived: bool = False, db: Session = Depends(session.get_db),
                    user: models.User = Depends(current_user)):
    ''' The user's active categories; archived ones too on request. '''
    return category.list_categories(db, include_archived, user_id=user.id)


@router.post('', response_model=schemas.CategoryResponse, status_code=status.HTTP_201_CREATED,
             responses={200: {'description': 'An archived category with this name is active again',
                              'model': schemas.CategoryResponse}})
def create_category(item: schemas.CategoryCreate, response: Response,
                    db: Session = Depends(session.get_db),
                    user: models.User = Depends(current_user)):
    ''' Create a category; names are unique per user ignoring case (409 for an active one).
    A name matching an archived category makes that category active again: 200 instead of 201. '''
    with http_errors():
        created, is_new = category.create_or_revive_category(db, item, user_id=user.id)
    if not is_new:
        response.status_code = status.HTTP_200_OK
    return created


@router.patch('/{category_id}', response_model=schemas.CategoryResponse)
def update_category(
        category_id: int, item: schemas.CategoryUpdate, db: Session = Depends(session.get_db),
        user: models.User = Depends(current_user)):
    ''' Rename or (un)archive a category. '''
    with http_errors():
        return category.update_category(db, category_id, item, user_id=user.id)


@router.delete('/{category_id}', status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
        category_id: int, detach_tasks: bool = False, move_to: int | None = None,
        db: Session = Depends(session.get_db), user: models.User = Depends(current_user)):
    ''' Delete a category. One with tasks returns 409 unless move_to=<id> moves them to another
    active category of the user, or detach_tasks=true keeps them without a category. An invalid
    move_to (missing, archived, the same category, or combined with detach_tasks) returns 422. '''
    with http_errors():
        category.delete_category(db, category_id, detach_tasks, move_to, user_id=user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

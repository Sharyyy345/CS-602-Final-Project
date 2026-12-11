import logging
from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from backend import User, engine
from .utils import format_user_info, validate_session_token

logger = logging.getLogger(name=__name__)

users_router = APIRouter(
    prefix='/users',
    tags=['users'],
    )

PAGINATION_LIMIT = 10

@users_router.get('/all/count')
def read_all_users_count():
    with Session(engine) as session:
        stmt = select(func.count()).select_from(User)

        try:
            n_users = session.execute(stmt).scalar()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )

        return {'detail': n_users}
    
@users_router.get('/me')
def read_my_user(request:Request):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        user = session.get(User, session_token.user_id)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail='User not found',
                )

        try:
            info = format_user_info(user, mode='json', by_alias=True)
        except Exception as e:
            logger.error('Error formatting response', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem generating a valid response with the requested data'
                )
        
        return {'detail': info}

@users_router.get('/all')
def read_all_users(username:str='', last_user_id:int|None=None):
    with Session(engine) as session:
        stmt = select(User).where(User.username.ilike(f'%{username}%'))
        
        if last_user_id is not None:
            stmt = stmt.where(User.id > last_user_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(User.id)

        try:
            users = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        try:
            info = [format_user_info(user, mode='json', by_alias=True) for user in users]
        except Exception as e:
            logger.error('Error formatting response', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem generating a valid response with the requested data'
                )
        
        return {'detail': info}

@users_router.get('/{user_id}')
def read_user(user_id:int):
    with Session(engine) as session:
        stmt = select(User).where(User.id == user_id)

        try:
            user = session.execute(stmt).scalars().one_or_none()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail='User not found',
                )
        try:
            info = format_user_info(user, mode='json', by_alias=True)
        except Exception as e:
            logger.error('Error formatting response', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem generating a valid response with the requested data'
                )
        
        return {'detail': info}
    
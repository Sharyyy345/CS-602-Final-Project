import logging
from datetime import timezone
from fastapi import status, HTTPException, Response, Request, APIRouter
from sqlalchemy.orm import Session
from sqlalchemy import select, delete
from backend import (
    password_checker, session_token_checker, engine, 
    app_settings, UserRegistrationValidator, UserLoginValidator,
    User, SessionToken
    )
from .utils import format_user_info

logger = logging.getLogger(name=__name__)

auth_router = APIRouter(
    prefix='/auth',
    tags=['auth'],
    )

@auth_router.post('/register')
def create_user(input:UserRegistrationValidator):
    username = input.username
    email = input.email
    password = input.password

    with Session(engine) as session:
        stmt = select(User).where((User.username == username) | (User.email == email))
        try:
            result = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        if result:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail='User with this username or email already exists',
                )

        user = User(username=username, email=email, password_hash=password_checker.get_hash(password))
        try:
            session.add(user)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem registering your information'
                )

        try:
            info = [format_user_info(user, mode='json', by_alias=True)]
        except Exception as e:
            logger.error('Error formatting response', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem generating a valid response with the requested data'
                )

        return {'detail': info}

@auth_router.post('/login')
def login(input:UserLoginValidator, response:Response):
    email = input.email
    password = input.password
    
    with Session(engine) as session:
        stmt = select(User).where(User.email == email)
        try:
            user = session.execute(stmt).scalars().one_or_none()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        if user is None or not password_checker.matches_hash(password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail='Bad credentials'
                )

        token = session_token_checker.generate_token()
        session_token = SessionToken(
            token_hash=session_token_checker.get_hash(token), 
            user_id=user.id, 
            expired_at=session_token_checker.get_expiration_time(),
            )

        try:
            session.add(session_token)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem preparing your session token'
                )

        response.set_cookie(
            key=app_settings.SESSION_TOKEN_COOKIE_KEY,
            value=token,
            max_age=app_settings.SESSION_TOKEN_MAX_AGE_SECONDS,
            expires=session_token.expired_at.astimezone(tz=timezone.utc),
            path='/',
            secure=True,
            httponly=True,
            samesite="none",
            )

        return {'detail': 'Logged in'}
    
@auth_router.post('/logout')
def logout(request:Request, response:Response):
    session_token = request.cookies.get(app_settings.SESSION_TOKEN_COOKIE_KEY, '')

    with Session(engine) as session:
        try:
            stmt = delete(SessionToken).where(SessionToken.token_hash == session_token_checker.get_hash(session_token))
            session.execute(stmt)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem revoking your session token',
                )

    response.delete_cookie(
        app_settings.SESSION_TOKEN_COOKIE_KEY, 
        path='/', 
        secure=True, 
        httponly=True
        )

    return {'detail': 'Logged out'}

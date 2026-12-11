import logging
from fastapi import status, HTTPException, APIRouter
from backend import engine
from sqlalchemy.orm import Session
from sqlalchemy import text

logger = logging.getLogger(name=__name__)

health_router = APIRouter(
    prefix='/health',
    tags=['health'],
    )

@health_router.get('/app')
def get_app_health():
    return {'detail': 'Live'}

@health_router.get('/database')
def get_database_health():
    with Session(engine) as session:
        stmt = text('SELECT * FROM information_schema.tables')
        try:
            _ = session.execute(stmt)
            logger.info(f'Successfully connected to database')
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Not Live'
                )
        return {'detail': 'Live'}
    
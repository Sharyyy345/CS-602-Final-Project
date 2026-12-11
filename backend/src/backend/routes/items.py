import logging
from fastapi import APIRouter, HTTPException, status
from backend import Item, engine
from sqlalchemy import select, and_, func
from sqlalchemy.orm import Session
from .utils import format_item_info

logger = logging.getLogger(name=__name__)

items_router = APIRouter(
    prefix='/items', 
    tags=['items'],
    )

PAGINATION_LIMIT = 10

@items_router.get('/all/count')
def read_all_items_count():
    with Session(engine) as session:
        stmt = select(func.count()).select_from(Item)

        try:
            n_items = session.execute(stmt).scalar()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )

        return {'detail': n_items}
    
@items_router.get('/all')
def read_items_by_official_name(official_name:str='', last_item_id:int|None=None):
    keywords = official_name.strip().split(sep=' ')
    conditions = [Item.official_name.icontains(keyword, autoescape=True) for keyword in keywords]

    with Session(engine) as session:
        stmt = select(Item).where(and_(*conditions))
        
        if last_item_id is not None:
            stmt = stmt.where(Item.id > last_item_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(Item.id)

        try:
            items = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        try:
            info = [format_item_info(item, mode='json', by_alias=True) for item in items]
        except Exception as e:
            logger.error('Error formatting response', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem generating a valid response with the requested data'
                )
                
        return {'detail': info}

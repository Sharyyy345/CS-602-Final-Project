import logging
from fastapi import APIRouter, Request, status, HTTPException
from backend import (
    Collection, engine, User,
    CollectionCreationValidator, CollectionUpdateValidator,
    CollectionItem, Item, CollectionItemUpdateValidator,
    CollectionItemCreationValidator, CollectionLike,
    )
from sqlalchemy import select, and_, func
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from .utils import (
    validate_session_token, format_collection_info, format_user_info, 
    format_item_info, format_collection_item_info, get_collection_if_exists,
    format_collection_like_info,
    )

logger = logging.getLogger(name=__name__)

collections_router = APIRouter(
    prefix='/collections', 
    tags=['collections'],
    )

PAGINATION_LIMIT = 10

def format_response(
        collection:Collection, 
        collection_items:list[CollectionItem]|None=None,
        collection_like:CollectionLike|None=None,
        **kwargs,
        ):
    try:
        response = {
            'collection_info': format_collection_info(collection, **kwargs),
            'owner_info': format_user_info(collection.user, **kwargs),
            }

        if collection_items is not None:
            response['item_info'] = []

            for collection_item in collection_items:
                item = collection_item.item
                response['item_info'].append(format_item_info(item, **kwargs) | format_collection_item_info(collection_item, **kwargs))

        if collection_like is not None:
            response['like_info'] = format_collection_like_info(collection_like, **kwargs)
    except Exception as e:
        logger.error('Error formatting response', exc_info=e)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='There was a problem generating a valid response with the requested data'
            )

    return response

@collections_router.get('/all/count')
def read_all_collections_count():
    with Session(engine) as session:
        stmt = select(func.count()).select_from(Collection)

        try:
            n_collections = session.execute(stmt).scalar()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )

        return {'detail': n_collections}
    
@collections_router.post('/me/new')
def create_my_new_collection(input:CollectionCreationValidator, request:Request):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = Collection(
            user_id=session_token.user_id,
            **input.model_dump(mode='python')
            )

        try:
            session.add(collection)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem creating your new collection'
                )

        info = [format_response(collection, mode='json', by_alias=True)]
        return {'detail': info}

@collections_router.post('/me/{collection_id}/items/new')
def create_my_new_collection_item(input:CollectionItemCreationValidator, request:Request, collection_id:int):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        if collection.user_id != session_token.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='You do not have permission to modify this collection',
                )

        stmt = select(Item).where(Item.id == input.item_id)
        try:
            item = session.execute(stmt).scalars().one_or_none()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        if item is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='Item not found')

        collection_item = CollectionItem(
            collection_id=collection_id,
            **input.model_dump(mode='python')
            )

        try:
            session.add(collection_item)
            collection.updated_at = datetime.now(tz=timezone.utc)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail='There was a problem adding your new item to your collection'
                )

        info = format_response(collection, collection_items=[collection_item], mode='json', by_alias=True)
        return {'detail': info}

@collections_router.post('/likes/me/{collection_id}')
def create_my_collection_like(request:Request, collection_id:int):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        stmt = (
            select(CollectionLike)
            .where(CollectionLike.collection_id == collection_id)
            .where(CollectionLike.user_id == session_token.user_id)
            )
        try:
            collection_like = session.execute(stmt).scalars().one_or_none()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        if collection_like is not None:
            try:
                session.delete(collection_like)
                session.commit()
            except Exception:
                session.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT, 
                    detail='There was a problem deleting your collection like'
                    )
            return {'detail': 'Unliked'}

        collection_like = CollectionLike(collection_id=collection_id, user_id=session_token.user_id)
        try:
            session.add(collection_like)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem creating your collection like',
                )

        return {'detail': 'Liked'}
    
@collections_router.get('/all')
def read_all_collections(name:str='', username:str='', last_collection_id:int|None=None):
    with Session(engine) as session:
        stmt = select(Collection)

        if username:
            stmt = stmt.join(Collection.user).where(User.username.icontains(username.strip(), autoescape=True))

        if name:
            keywords = name.strip().split(sep=' ')
            conditions = [Collection.name.icontains(keyword, autoescape=True) for keyword in keywords]
            stmt = stmt.where(and_(*conditions))

        if last_collection_id is not None:
            stmt = stmt.where(Collection.id > last_collection_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(Collection.id)

        try:
            collections = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        info = [format_response(collection, mode='json', by_alias=True) for collection in collections]
        return {'detail': info}

@collections_router.get('/user/{user_id}/all')
def read_all_user_collections(user_id:int, last_collection_id:int|None=None):
    with Session(engine) as session:
        stmt = select(Collection).where(Collection.user_id == user_id)

        if last_collection_id is not None:
            stmt = stmt.where(Collection.id > last_collection_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(Collection.id)

        try:
            collections = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        info = [format_response(collection, mode='json', by_alias=True) for collection in collections]
        return {'detail': info}

@collections_router.get('/{collection_id}/items/all')
def read_all_collection_items(collection_id:int, official_name:str='', last_item_id:int|None=None):
    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        stmt = (
            select(CollectionItem)
            .join(CollectionItem.item)
            .where(CollectionItem.collection_id == collection_id)
            )
        
        if official_name:
            keywords = official_name.strip().split(sep=' ')
            conditions = [Item.official_name.icontains(keyword, autoescape=True) for keyword in keywords]
            stmt = stmt.where(and_(*conditions))

        if last_item_id is not None:
            stmt = stmt.where(CollectionItem.item_id > last_item_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(CollectionItem.item_id)

        try:
            collection_items = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        info = format_response(collection, collection_items=collection_items, mode='json', by_alias=True)
        return {'detail': info}
    
@collections_router.get('/me/all')
def read_all_my_collections(request:Request, name:str='', last_collection_id:int|None=None):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        stmt = select(Collection).where(Collection.user_id == session_token.user_id)

        if name:
            keywords = name.strip().split(sep=' ')
            conditions = [Collection.name.icontains(keyword, autoescape=True) for keyword in keywords]
            stmt = stmt.where(and_(*conditions))

        if last_collection_id is not None:
            stmt = stmt.where(Collection.id > last_collection_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(Collection.id)

        try:
            collections = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        info = [format_response(collection, mode='json', by_alias=True) for collection in collections]
        return {'detail': info}

@collections_router.get('/me/{collection_id}/items/all')
def read_all_my_collection_items(request:Request, collection_id:int, official_name:str='', last_item_id:int|None=None):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        if collection.user_id != session_token.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='You do not have permission to modify this collection',
                )

        stmt = (
            select(CollectionItem)
            .join(CollectionItem.item)
            .where(CollectionItem.collection_id == collection_id)
            )
        
        if official_name:
            keywords = official_name.strip().split(sep=' ')
            conditions = [Item.official_name.icontains(keyword, autoescape=True) for keyword in keywords]
            stmt = stmt.where(and_(*conditions))

        if last_item_id is not None:
            stmt = stmt.where(CollectionItem.item_id > last_item_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(CollectionItem.item_id)

        try:
            collection_items = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        info = format_response(collection, collection_items=collection_items, mode='json', by_alias=True)
        return {'detail': info}  

@collections_router.get('/likes/me/all')
def read_all_my_collection_likes(request:Request, collection_name:str='', last_collection_like_id:int|None=None):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        stmt = (
            select(CollectionLike)
            .join(Collection)
            .where(CollectionLike.user_id == session_token.user_id)
            )

        if collection_name:
            keywords = collection_name.strip().split(sep=' ')
            conditions = [Collection.name.icontains(keyword, autoescape=True) for keyword in keywords]
            stmt = stmt.where(and_(*conditions))

        if last_collection_like_id is not None:
            stmt = stmt.where(CollectionLike.id > last_collection_like_id)
        stmt = stmt.limit(PAGINATION_LIMIT).order_by(CollectionLike.id)

        try:
            collection_likes = session.execute(stmt).scalars().all()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        info = [
            format_response(
                collection_like.collection, 
                collection_like=collection_like, 
                mode='json', 
                by_alias=True
                ) for collection_like in collection_likes
            ]
        return {'detail': info}

@collections_router.put('/me/{collection_id}')
def update_my_collection(input:CollectionUpdateValidator, request:Request, collection_id:int):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        if collection.user_id != session_token.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='You do not have permission to modify this collection',
                )

        try:
            if input.name is not None:
                collection.name = input.name
            if input.description is not None:
                collection.description = input.description
            collection.updated_at = datetime.now(tz=timezone.utc)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem updating your collection',
                )

        return {'detail': [format_collection_info(collection, mode='json', by_alias=True)]}

@collections_router.put('/me/{collection_id}/items/{item_id}')
def update_my_collection_item(input:CollectionItemUpdateValidator, request:Request, collection_id:int, item_id:int):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        if collection.user_id != session_token.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='You do not have permission to modify this collection',
                )

        stmt = select(CollectionItem).where(CollectionItem.collection_id == collection_id).where(CollectionItem.item_id == item_id)
        collection_item = session.execute(stmt).scalars().one_or_none()

        if collection_item is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, 
                detail='Collection item not found',
                )

        try:
            if input.quantity is not None:
                collection_item.quantity = input.quantity
            collection_item.updated_at = datetime.now(tz=timezone.utc)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem updating your collection item',
                )
        
        return {'detail': format_response(collection, collection_items=[collection_item], mode='json', by_alias=True)}

@collections_router.delete('/me/{collection_id}')
def delete_my_collection(request:Request, collection_id:int):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        if collection.user_id != session_token.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='You do not have permission to modify this collection',
                )
              
        try:
            session.delete_all(collection.likes)
            session.delete_all(collection.items)
            session.delete(collection)
            session.commit()
        except Exception as e:
            logger.error('Error deleting collection and its items', exc_info=e)
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem deleting your collection and its items',
                )

        return {'detail': []}
    
@collections_router.delete('/me/{collection_id}/items/{item_id}')
def delete_my_collection_item(request:Request, collection_id:int, item_id:int):
    session_token = validate_session_token(request)

    with Session(engine) as session:
        collection = session.merge(get_collection_if_exists(collection_id))

        if collection.user_id != session_token.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='You do not have permission to modify this collection',
                )

        stmt = select(CollectionItem).where(CollectionItem.collection_id == collection_id).where(CollectionItem.item_id == item_id)
        try:
            collection_item = session.execute(stmt).scalars().one_or_none()
        except Exception as e:
            logger.error('There was a problem communicating with the database', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
        if collection_item is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, 
                detail='Collection item not found',
                )
        
        try:
            session.delete(collection_item)
            collection.updated_at = datetime.now(tz=timezone.utc)
            session.commit()
        except Exception:
            session.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, 
                detail='There was a problem deleting your collection item',
                )

        return {'detail': []}
    
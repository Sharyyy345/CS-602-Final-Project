from fastapi import Request, status, HTTPException
from backend import (
    engine, app_settings, SessionToken, session_token_checker,
    UserInfoValidator, mapper_to_dict, User, Collection, CollectionInfoValidator,
    Item, ItemInfoValidator, CollectionItem, CollectionItemInfoValidator,
    CollectionLikeInfoValidator, CollectionLike,
    )
from sqlalchemy import select
from sqlalchemy.orm import Session

def validate_session_token(request:Request):
    token = request.cookies.get(app_settings.SESSION_TOKEN_COOKIE_KEY, '')
    if not token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail='Must be logged in'
            )

    with Session(engine) as session:
        stmt = select(SessionToken).where(SessionToken.token_hash == session_token_checker.get_hash(token))
        session_token = session.execute(stmt).scalars().one_or_none()

        if session_token is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='Must be logged in'
                )

        if session_token_checker.is_expired(session_token.expired_at):
            try:
                session.delete(session_token)
                session.commit()
            except Exception:
                session.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT, 
                    detail='There was a problem revoking your session token'
                    )
            
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail='Must be logged in'
                )

        return session_token

def get_collection_if_exists(collection_id:int):
    with Session(engine) as session:
        stmt = select(Collection).where(Collection.id == collection_id)
        collection = session.execute(stmt).scalars().one_or_none()

        if collection is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, 
                detail='Collection not found',
                )
        
        return collection
    
def format_user_info(user:User, **kwargs):
    return UserInfoValidator(**mapper_to_dict(user)).model_dump(**kwargs)

def format_collection_info(collection:Collection, **kwargs):
    d = mapper_to_dict(collection)
    d['n_unique_items'] = len(collection.items)
    d['total_quantity'] = sum([item.quantity for item in collection.items])
    d['n_likes'] = len(collection.likes)
    collection_info = CollectionInfoValidator(**d).model_dump(**kwargs)
    return collection_info

def format_item_info(item:Item, **kwargs):
    return ItemInfoValidator(**mapper_to_dict(item)).model_dump(**kwargs)

def format_collection_item_info(collection_item:CollectionItem, **kwargs):
    return CollectionItemInfoValidator(**mapper_to_dict(collection_item)).model_dump(**kwargs)

def format_collection_like_info(collection_like:CollectionLike, **kwargs):
    return CollectionLikeInfoValidator(**mapper_to_dict(collection_like)).model_dump(**kwargs)

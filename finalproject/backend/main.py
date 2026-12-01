'''
Launchpoint for FastAPI app.
'''

from fastapi import FastAPI, Depends, status, HTTPException
from finalproject.backend.db import engine
from sqlalchemy.orm import Session
from finalproject.backend.models import Item, Collection, User, CollectionItem
from sqlalchemy import select
from finalproject.backend.models import model_to_dict
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from typing import Annotated

app = FastAPI() # defines the app (stores end points)
security = HTTPBasic()

def get_current_user(credentials: Annotated[HTTPBasicCredentials, Depends(security)]):
    with Session(engine) as session:
        stmt = select(User).where(User.username == credentials.username).where(User.password == credentials.password)
        result = session.execute(stmt).scalars().one_or_none()

        if result is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail='Incorrect credentials',
                headers={'WWW-Authenticate': 'Basic'}
                )
        
    return result

@app.get("/users/me")
def read_current_user(user: Annotated[User, Depends(get_current_user)]):
    return model_to_dict(user)

@app.get("/items/{item_id}") # Defines endpoint
def read_item(item_id: int):
    with Session(engine) as session:
        stmt = select(Item).where(Item.id == item_id)

        result = session.execute(stmt).scalars().one_or_none()

        if result is None:
            return {}

        return model_to_dict(result)

# Get collection by ID
@app.get("/collections/{collection_id}") # Defines endpoint
def read_collection(collection_id: int):
    with Session(engine) as session:
        stmt = select(Collection).where(Collection.id == collection_id)

        result = session.execute(stmt).scalars().one_or_none()

        if result is None:
            return {}

        return model_to_dict(result)

@app.post("/collections/")
def create_collection(user: Annotated[User, Depends(get_current_user)]):
    return 1
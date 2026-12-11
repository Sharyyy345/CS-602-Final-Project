from pydantic import (
    BaseModel, EmailStr, AfterValidator, StringConstraints, 
    field_validator, PositiveInt, AwareDatetime, Field
    )
from datetime import date
from backend import password_checker
from typing import Annotated

def is_valid_password(password:str) -> str:
    valid = password_checker.meets_complexity_requirements(password)
    if not valid:
        raise ValueError('Password does not meet complexity requirements')
    return password

ValidPassword = Annotated[str, AfterValidator(is_valid_password)]
StrippedStr = Annotated[str, StringConstraints(strip_whitespace=True, ascii_only=True)]

class UserRegistrationValidator(BaseModel):
    username: StrippedStr
    email: EmailStr
    password: ValidPassword

    @field_validator("email", mode='after')
    @classmethod
    def normalize_email(cls, value:str):
        value = value.strip().lower()
        if not value.isascii():
            raise ValueError("email must contain only ASCII characters")
        return value

class UserLoginValidator(BaseModel):
    email: EmailStr
    password: ValidPassword

    @field_validator("email", mode='after')
    @classmethod
    def normalize_email(cls, value:str):
        value = value.strip().lower()
        if not value.isascii():
            raise ValueError("email must contain only ASCII characters")
        return value

class CollectionCreationValidator(BaseModel):
    name: StrippedStr = Field(serialization_alias='collection_name')
    description: StrippedStr = Field(default='', serialization_alias='collection_description')

class CollectionUpdateValidator(BaseModel):
    name: StrippedStr = Field(default=None, serialization_alias='collection_name')
    description: StrippedStr = Field(default=None, serialization_alias='collection_description')

class CollectionItemCreationValidator(BaseModel):
    item_id: PositiveInt
    quantity: PositiveInt

class CollectionItemUpdateValidator(BaseModel):
    quantity: PositiveInt = Field(default=None)

class UserInfoValidator(BaseModel):
    id: PositiveInt = Field(serialization_alias='user_id')
    username: StrippedStr
    created_at: AwareDatetime = Field(serialization_alias='user_created_at')

class CollectionInfoValidator(BaseModel):
    id: PositiveInt = Field(serialization_alias='collection_id')
    user_id: PositiveInt = Field(serialization_alias='owner_id')
    name: StrippedStr
    description: StrippedStr
    n_unique_items: int = 0
    total_quantity: int = 0
    n_likes: int = Field(default=0, serialization_alias='n_collection_likes')
    created_at: AwareDatetime = Field(serialization_alias='collection_created_at')
    updated_at: AwareDatetime = Field(serialization_alias='collection_updated_at')

class ItemInfoValidator(BaseModel):
    id: PositiveInt = Field(serialization_alias='item_id')
    official_name: StrippedStr
    img_url: str
    released_on: date = Field(serialization_alias='item_release_date')
    metal_type: StrippedStr
    jewelry_type: StrippedStr

class CollectionItemInfoValidator(BaseModel):
    collection_id: PositiveInt
    item_id: PositiveInt
    quantity: PositiveInt
    added_at: AwareDatetime = Field(serialization_alias='added_to_collection_at')
    updated_at: AwareDatetime = Field(serialization_alias='updated_in_collection_at')

class CollectionLikeInfoValidator(BaseModel):
    id: PositiveInt = Field(serialization_alias='collection_like_id')
    collection_id: PositiveInt
    user_id: PositiveInt
    liked_at: AwareDatetime = Field(serialization_alias='collection_liked_at')

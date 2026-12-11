import logging
from enum import StrEnum
from typing import List
from datetime import datetime, timezone
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy import String, ForeignKey, DateTime, func, Date, UniqueConstraint

logger = logging.getLogger(name=__name__)

def mapper_to_dict(mapper) -> dict[str]:
    '''
    Converts a SQLAlchemy mapper class instance to a dictionary.
    '''

    d = {}

    for column in mapper.__table__.columns:
        d[column.name] = getattr(mapper, column.name)

    return d

class MetalType(StrEnum):
    STERLING_SILVER = "sterling silver"
    SOLID_14K_GOLD = "solid 14k gold"
    PLATINUM_PLATED = "platinum plated"
    GOLD_PLATED = "gold plated"
    TWO_TONE = "two tone"

class JewelryType(StrEnum):
    RING = "ring"
    NECKLACE = "necklace"
    CHARM = "charm"
    BRACELET = "bracelet"
    EARRINGS = "earrings"

class Base(DeclarativeBase):
    pass

db_metadata = Base.metadata
db_metadata.naming_convention = { # see https://docs.sqlalchemy.org/en/21/core/constraints.html#configuring-constraint-naming-conventions
    "ix": "ix %(column_0_label)s",
    "uq": "uq %(table_name)s %(column_0_name)s",
    "ck": "ck %(table_name)s %(constraint_name)s",
    "fk": "fk %(table_name)s %(column_0_name)s %(referred_table_name)s",
    "pk": "pk %(table_name)s",
}
logger.info('Database metadata assigned')

class User(Base):
    __tablename__ = 'users'

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(256), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )
    collections: Mapped[List['Collection']] = relationship(back_populates='user')
    collection_likes: Mapped[List['CollectionLike']] = relationship(back_populates='user')
    
class SessionToken(Base):
    __tablename__ = 'session_tokens'
    
    token_hash: Mapped[str] = mapped_column(String(256), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), nullable=False)
    expired_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )

class Item(Base):
    __tablename__ = 'items'

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    official_name: Mapped[str] = mapped_column(String(256), nullable=False, index=True)
    img_url: Mapped[str] = mapped_column(String(256), nullable=False)
    released_on: Mapped[Date] = mapped_column(
        Date(), 
        nullable=False, 
        default=lambda: datetime.now().date(),
        server_default=func.current_date()
        )
    metal_type: Mapped[MetalType]
    jewelry_type: Mapped[JewelryType]

class Collection(Base):
    __tablename__ = 'collections'

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), nullable=False)
    name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    description: Mapped[str] = mapped_column(String(128), nullable=False, default='')
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )
    user: Mapped[User] = relationship(back_populates='collections')
    items: Mapped[List['CollectionItem']] = relationship(back_populates='collection')
    likes: Mapped[List['CollectionLike']] = relationship(back_populates='collection')

class CollectionItem(Base):
    __tablename__ = 'collection_items'

    collection_id: Mapped[int] = mapped_column(ForeignKey('collections.id'), primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey('items.id'), primary_key=True)
    quantity: Mapped[int] = mapped_column(nullable=False, default=1)
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )
    collection: Mapped[Collection] = relationship(back_populates='items')
    item: Mapped[Item] = relationship()

class CollectionLike(Base):
    __tablename__ = 'collection_likes'
    __table_args__ = (
        UniqueConstraint('collection_id', 'user_id', name='uq collection_likes collection_id user_id'),
        )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    collection_id: Mapped[int] = mapped_column(ForeignKey('collections.id'), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), nullable=False, index=True)
    liked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        nullable=False, 
        default=lambda: datetime.now(tz=timezone.utc),
        server_default=func.now()
        )
    user: Mapped[User] = relationship(back_populates='collection_likes')
    collection: Mapped[Collection] = relationship(back_populates='likes')
    
'''
Script for loading sample data into the database.
'''

import argparse
from polyfactory.factories.sqlalchemy_factory import SQLAlchemyFactory
from backend import (
    User, password_checker, Item, Collection, CollectionItem,
    CollectionLike, password_checker
    )
from faker import Faker
from polyfactory import Use
from polyfactory.decorators import post_generated
import string
from datetime import datetime, timezone

FAKE_PASSWORD = 'abcdeABCDE1234!!'
FAKE_ITEM_CATEGORIES = [
    'flower', 'moon', 'heart', 'bow', 
    'butterfly', 'christmas', 'halloween', 
    'friendship', 'mom', 'daughter', 'sun',
    ]
FAKE_ITEM_IMG_URL = ''

class UserFactory(SQLAlchemyFactory[User]):
    __faker__ = Faker(locale='en')
    __set_as_default_factory_for_type__ = True
    __set_primary_key__ = False
    __set_foreign_keys__ = False
    __set_relationships__ = False
    
    username = Use(__faker__.user_name)
    password_hash = Use(password_checker.get_hash, FAKE_PASSWORD)
    created_at = Use(__faker__.date_time_between_dates, datetime_start=datetime(2023, 1, 1), tzinfo=timezone.utc)

    @post_generated
    @classmethod
    def email(cls, username:str):
        return (
            f'{username}'
            f'{'' if cls.__random__.randint(0, 1) else cls.__random__.choice(['.','-','_'])+cls.__faker__.word()}'
            f'@{cls.__faker__.free_email_domain()}'
            )

class ItemFactory(SQLAlchemyFactory[Item]):
    __faker__ = Faker(locale='en')
    __set_as_default_factory_for_type__ = True
    __set_foreign_keys__ = False
    __set_primary_key__ = False

    img_url = FAKE_ITEM_IMG_URL

    released_on = Use(__faker__.date_between_dates, date_start=datetime(2016, 1, 1))

    @post_generated # see https://polyfactory.litestar.dev/latest/usage/decorators.html#the-post-generated-decorator
    @classmethod
    def official_name(cls, jewelry_type, metal_type):
        return string.capwords(
            (
                f'{metal_type.value} '
                f'{cls.__faker__.word(part_of_speech='adjective')} '
                f'{' '.join(cls.__faker__.words(nb=2, ext_word_list=FAKE_ITEM_CATEGORIES, unique=True))} '
                f'{jewelry_type.value}'
                )
            )

class CollectionFactory(SQLAlchemyFactory[Collection]):
    __faker__ = Faker(locale='en')
    __set_as_default_factory_for_type__ = True
    __set_primary_key__ = False
    __set_relationships__ = False

    name = Use(
        lambda x, y: (
            f'{y(
                ext_word_list=['The', 'My', 'Our', 'A', 'An']
                )} '
            f'{x(
                part_of_speech='adjective'
                ).capitalize()} '
            f'{y(
                ext_word_list=[
                    'Pandora Jewelry Collection', 'Jewelry Collection', 
                    'Pandora Collection', 'Pandora Jewelry', 
                    'Jewelry', 'Collection']
                )}'
            ), 
            __faker__.word,
            __faker__.word
        )
    description = Use(__faker__.sentence, nb_words=4, variable_nb_words=True)
    created_at = Use(__faker__.date_time_between_dates, datetime_start=datetime(2023, 1, 1), tzinfo=timezone.utc)

    @post_generated
    @classmethod
    def updated_at(cls, created_at:datetime):
        return cls.__faker__.date_time_between_dates(datetime_start=created_at, tzinfo=timezone.utc)
    
class CollectionItemFactory(SQLAlchemyFactory[CollectionItem]):
    __faker__ = Faker(locale='en')
    __set_as_default_factory_for_type__ = True
    __set_primary_key__ = False
    __set_foreign_keys__ = False
    __set_relationships__ = False

    quantity = Use(__faker__.random_int, min=1, max=10)
    added_at = Use(__faker__.date_time_between_dates, datetime_start=datetime(2023, 1, 1), tzinfo=timezone.utc)

    @post_generated
    @classmethod
    def updated_at(cls, added_at:datetime):
        return cls.__faker__.date_time_between_dates(datetime_start=added_at, tzinfo=timezone.utc)

class CollectionLikeFactory(SQLAlchemyFactory[CollectionLike]):
    __faker__ = Faker(locale='en')
    __set_as_default_factory_for_type__ = True
    __set_primary_key__ = False
    __set_relationships__ = False

    liked_at = Use(__faker__.date_time_between_dates, datetime_start=datetime(2023, 1, 1), tzinfo=timezone.utc)

def make_args_parser():
    parser = argparse.ArgumentParser(
        prog='Database Seeding Script',
        add_help=True,
    )

    parser.add_argument(
        '--n-users', 
        type=int, 
        nargs=2,
        default=[1, 3], 
        action='store',
        help='Random number of users to generate, between min and max (exclusive).',
        )

    parser.add_argument(
        '--n-items', 
        type=int, 
        nargs=2,
        default=[1, 3], 
        action='store',
        help='Random number of items to generate, between min and max (exclusive).',
        )

    parser.add_argument(
        '--n-collections', 
        type=int, 
        nargs=2,
        default=[0, 3], 
        action='store',
        help='Random number of collections to generate per user, between min and max (exclusive).',
        )

    parser.add_argument(
        '--n-collection-items', 
        type=int, 
        nargs=2,
        default=[0, 3], 
        action='store',
        help='Random number of collection items to generate per collection, between min and max (exclusive).',
        )

    parser.add_argument(
        '--n-collection-likes', 
        type=int, 
        nargs=2,
        default=[0, 3], 
        action='store',
        help='Random number of collection likes to generate per user between min and max (exclusive).',
        )
    
    parser.add_argument(
        '--truncate-tables',
        action='store_true',
        help='If specified, truncate all tables prior to inserting new data.',
        )

    return parser

def main(args:argparse.Namespace):
    from sqlalchemy.orm import Session
    from backend import engine, db_metadata
    from sqlalchemy import text
    import random

    n_users = random.choice(range(*args.n_users))
    print(f'Will generate {n_users} users total')

    n_items = random.choice(range(*args.n_items))
    print(f'Will generate {n_items} items total')

    print(f'Will generate [{args.n_collections[0]}, {args.n_collections[1]}) collections per user')

    if args.n_collection_items[1]-1 > n_items:
        curr_ub = args.n_collection_items[1]
        new_ub = n_items + 1
        print(f'Only {n_items} items available, upper bound of number of collection items (per collection) was adjusted from {curr_ub} to {new_ub}')
        args.n_collection_items[1] = new_ub
    print(f'Will generate [{args.n_collection_items[0]}, {args.n_collection_items[1]}) collection items per collection')

    with Session(engine) as session:
        n_records = 0
        if args.truncate_tables:
            tables = [f'\"{name}\"' for name in db_metadata.tables.keys()]
            print(f'Truncating the following tables before loading new data: {tables}')
            session.execute(text(f'TRUNCATE TABLE {','.join(tables)} RESTART IDENTITY'))

        UserFactory.__session__ = session
        ItemFactory.__session__ = session
        CollectionFactory.__session__ = session
        CollectionItemFactory.__session__ = session
        CollectionLikeFactory.__session__ = session

        users = UserFactory.batch(n_users)
        session.add_all(users)
        session.flush()
        n_records += len(users)

        items = ItemFactory.batch(n_items)
        session.add_all(items)
        session.flush()
        n_records += len(items)

        collections: list[Collection] = []
        for user in users:
            n_collections = random.choice(range(*args.n_collections))
            collections += [CollectionFactory.build(user_id=user.id) for _ in range(n_collections)]
        session.add_all(collections)
        session.flush()
        n_records += len(collections)

        n_collections = len(collections)
        if args.n_collection_likes[1]-1 > n_collections:
            curr_ub = args.n_collection_likes[1]
            new_ub = n_collections+1
            print(f'Only {n_users} users and {n_collections} collections available, upper bound of number of collection likes (per user) was adjusted from {curr_ub} to {new_ub}')
            args.n_collection_likes[1] = new_ub
        print(f'Will generate [{args.n_collection_likes[0]}, {args.n_collection_likes[1]}) collection likes per user')

        collection_items: list[CollectionItem] = []
        for collection in collections:
            n_collection_items = random.choice(range(*args.n_collection_items))
            chosen_items = random.sample(items, k=n_collection_items)
            collection_items += [
                CollectionItemFactory.build(
                    collection_id=collection.id,
                    item_id=chosen_items[i].id
                    ) for i in range(n_collection_items)
                ]
        session.add_all(collection_items)
        session.flush()
        n_records += len(collection_items)

        collection_likes: list[CollectionLike] = []
        for user in users:
            n_collection_likes = random.choice(range(*args.n_collection_likes))
            chosen_collections = random.sample(collections, k=n_collection_likes)
            collection_likes += [
                CollectionLikeFactory.build(
                    user_id=user.id, 
                    collection_id=chosen_collections[i].id
                    ) for i in range(n_collection_likes)
                ]
        session.add_all(collection_likes)
        session.flush()
        n_records += len(collection_likes)

        print(f'Committing {n_records} total records...')
        session.commit()

if __name__ == '__main__':
    args = make_args_parser().parse_args()
    main(args)

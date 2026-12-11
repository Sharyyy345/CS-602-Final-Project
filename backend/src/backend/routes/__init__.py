from .auth import auth_router
from .items import items_router
from .collections import collections_router
from .users import users_router
from .health import health_router

routers = [auth_router, items_router, collections_router, users_router, health_router]

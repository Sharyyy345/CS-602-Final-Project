'''
Launchpoint for FastAPI backend server app.
'''

import logging
from fastapi import FastAPI
from backend.routes import routers
from backend import app_settings

logger = logging.getLogger(name=__name__)

app = FastAPI()
logger.info('Created FastAPI instance')

for router in routers:
    app.include_router(router)
logger.info('Finished including all APIRouters in app')

@app.get('/')
def about():
    return {'detail': f'Backend Server v{app_settings.VERSION}'}

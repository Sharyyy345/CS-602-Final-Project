'''
Launchpoint for FastAPI relay server app.
'''

import logging
import httpx
from fastapi import FastAPI, Request, Response, status, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from relay.config import app_settings

logger = logging.getLogger(name=__name__)

app = FastAPI()
logger.info('Created FastAPI instance')

app.add_middleware(
    CORSMiddleware,
    allow_origins=[app_settings.FRONTEND_SERVER],
    allow_credentials=True,
    allow_methods=['GET', 'POST', 'PUT', 'DELETE'],
    allow_headers=['*']
)
logger.info(f'Added CORS middleware to allow resource sharing with frontend ({app_settings.FRONTEND_SERVER})')

EXCLUDED_HEADERS = {
    "set-cookie",
    "connection",
    "keep-alive",
    "transfer-encoding",
    "content-length",
    'host',
}

@app.api_route("{path:path}", methods=["GET", "POST", "PUT", "DELETE"])
async def relay(path:str, request:Request):
    async with httpx.AsyncClient() as client:
        try:
            # 1. capture the frontend's request details
            incoming_data = await request.body()
            incoming_headers = dict(request.headers)
            headers = {k: v for k, v in incoming_headers.items() if k.lower() not in EXCLUDED_HEADERS}
        except Exception as e:
            logging.getLogger(name='uvicorn.error').error('Error while streaming request body', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        try:
            # 2. forward the request to the web server
            web_server_response = await client.request(
                method=request.method,
                url=f"{app_settings.WEB_SERVER}{path}",
                headers=headers,
                content=incoming_data,
                params=request.query_params
            )
        except Exception as e:
            logging.getLogger(name='uvicorn.error').error('Error while relaying request to web server and awaiting a response', exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, 
                detail='Internal server error'
                )
        
    # 3. return the web server's response to the frontend
    relay_response = Response(
        content=web_server_response.content,
        status_code=web_server_response.status_code,
        headers=dict(web_server_response.headers)
        )

    for cookie in web_server_response.headers.get_list("set-cookie"):
        relay_response.raw_headers.append((b"set-cookie", cookie.encode("latin-1")))

    return relay_response

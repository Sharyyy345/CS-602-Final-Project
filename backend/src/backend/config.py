import logging
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict
from dotenv import find_dotenv

logger = logging.getLogger(name=__name__)

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=find_dotenv(filename='.env', raise_error_if_not_found=False), 
        env_file_encoding='utf-8',
        )

    VERSION: str = '0.1.0'

    DB_DEPLOYMENT: Literal['local', 'gcp'] = 'local'

    DB_DIALECT: str = 'postgresql'
    DB_DRIVER: str = 'psycopg' # ignored for gcp; pg8000 is used for postgresql instead
    DB_USER_USERNAME: str
    DB_USER_PASSWORD: str
    DB_NAME: str
    DB_HOST: str = 'localhost' # ignored for gcp
    DB_PORT: int = 5432

    GCP_INSTANCE_CONNECTION_NAME: str = '' # ignored for local
    GCP_INSTANCE_IP_TYPE: Literal['private', 'public'] = 'private' # ignored for local

    PASSWORD_MIN_LEN: int = 16
    PASSWORD_MIN_UPPERCASE_CHARS: int = 5
    PASSWORD_MIN_LOWERCASE_CHARS: int = 5
    PASSWORD_MIN_NUMERIC_CHARS: int = 4
    PASSWORD_MIN_SPECIAL_CHARS: int = 2

    SESSION_TOKEN_COOKIE_KEY: str = 'session_token'
    SESSION_TOKEN_MAX_AGE_SECONDS: int = 600
    
app_settings = Settings()
logger.info('Loaded app settings from .env file')

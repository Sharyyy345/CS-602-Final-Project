import logging
from pydantic_settings import BaseSettings, SettingsConfigDict
from dotenv import find_dotenv

logger = logging.getLogger(name=__name__)

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=find_dotenv(filename='.env', raise_error_if_not_found=False), 
        env_file_encoding='utf-8',
        )
    
    FRONTEND_SERVER: str
    WEB_SERVER: str

app_settings = Settings()
logger.info('Loaded app settings from .env file')

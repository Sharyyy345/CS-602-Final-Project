from sqlalchemy import create_engine
from finalproject.backend.config import app_config

engine = create_engine(app_config.sqlalchemy_url)
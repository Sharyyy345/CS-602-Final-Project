import logging
import sqlalchemy
from sqlalchemy import create_engine
from backend.config import app_settings

logger = logging.getLogger(name=__name__)

if app_settings.DB_DEPLOYMENT == 'local':
    url = sqlalchemy.engine.URL.create(
        f'{app_settings.DB_DIALECT}+{app_settings.DB_DRIVER}',
        username=app_settings.DB_USER_USERNAME,
        password=app_settings.DB_USER_PASSWORD,
        host=app_settings.DB_HOST,
        port=app_settings.DB_PORT,
        database=app_settings.DB_NAME,
        )
    engine = create_engine(url)
else:
    from google.cloud.sql.connector import Connector, IPTypes
    import pg8000

    ip_type = IPTypes.PRIVATE if app_settings.GCP_INSTANCE_IP_TYPE == 'private' else IPTypes.PUBLIC
    
    connector = Connector(refresh_strategy='LAZY')

    def get_gcp_connection() -> pg8000.dbapi.Connection:
        conn: pg8000.dbapi.Connection = connector.connect(
            app_settings.GCP_INSTANCE_CONNECTION_NAME,
            'pg8000',
            user=app_settings.DB_USER_USERNAME,
            password=app_settings.DB_USER_PASSWORD,
            db=app_settings.DB_NAME,
            ip_type=ip_type,
            )
        return conn
    
    url = sqlalchemy.engine.URL.create(f'{app_settings.DB_DIALECT}+{'pg8000'}')
    engine = sqlalchemy.create_engine(url, creator=get_gcp_connection)

logger.info(f'Created SQLAlchemy database engine for {app_settings.DB_DEPLOYMENT} deployment')

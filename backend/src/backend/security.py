import logging
import re
from argon2 import PasswordHasher
from uuid import uuid4
from hashlib import sha256
import hmac
from datetime import datetime, timezone, timedelta

logger = logging.getLogger(name=__name__)

class PasswordChecker():
    def __init__(
            self, 
            min_len:int=16, 
            min_uppercase_chars:int=4, 
            min_lowercase_chars:int=4, 
            min_numeric_chars:int=4, 
            min_special_chars:int=4, 
            ):
        self.hasher = PasswordHasher()
        self.min_len = min_len
        self.min_uppercase_chars = min_uppercase_chars
        self.min_lowercase_chars = min_lowercase_chars
        self.min_numeric_chars = min_numeric_chars
        self.min_special_chars = min_special_chars
        self.uppercase_regex = r"[A-Z]"
        self.lowercase_regex = r"[a-z]"
        self.numeric_regex = r"\d"
        self.special_regex = r"\W"

    def meets_complexity_requirements(self, password:str) -> bool:
        if len(password) < self.min_len:
            return False
        
        n_uppercase = len(re.findall(self.uppercase_regex, password))
        n_lowercase = len(re.findall(self.lowercase_regex, password))
        n_numeric = len(re.findall(self.numeric_regex, password))
        n_special = len(re.findall(self.special_regex, password))

        if (
            n_uppercase < self.min_uppercase_chars or 
            n_lowercase < self.min_lowercase_chars or 
            n_numeric < self.min_numeric_chars or 
            n_special < self.min_special_chars
            ):
            return False

        return True

    def get_hash(self, password:str):
        return self.hasher.hash(password)

    def matches_hash(self, password:str, hash):
        try:
            self.hasher.verify(hash, password)
            return True
        except Exception:
            return False

class SessionTokenChecker():
    def __init__(
            self, 
            max_age_seconds:int,
            ):
        self.hasher = sha256
        self.generator = uuid4
        self.max_age_seconds = max_age_seconds

    def generate_token(self, *args, **kwargs) -> str:
        return str(self.generator(*args, **kwargs))

    def get_hash(self, token:str, **kwargs):
        return self.hasher(token.encode('utf-8'), **kwargs).hexdigest()

    def matches_hash(self, token_hash:str, other_hash:str):
        try:
            return hmac.compare_digest(token_hash, other_hash)
        except Exception:
            return False
        
    def get_expiration_time(self):
        return datetime.now(tz=timezone.utc) + timedelta(seconds=self.max_age_seconds)

    def is_expired(self, expired_at:datetime):
        return expired_at < datetime.now(tz=timezone.utc)
    

from backend import app_settings

password_checker = PasswordChecker(
    min_len=app_settings.PASSWORD_MIN_LEN,
    min_uppercase_chars=app_settings.PASSWORD_MIN_UPPERCASE_CHARS,
    min_lowercase_chars=app_settings.PASSWORD_MIN_LOWERCASE_CHARS,
    min_numeric_chars=app_settings.PASSWORD_MIN_NUMERIC_CHARS,
    min_special_chars=app_settings.PASSWORD_MIN_SPECIAL_CHARS,
    )
logger.info('Argon2 password checker created using app settings')

session_token_checker = SessionTokenChecker( 
    app_settings.SESSION_TOKEN_MAX_AGE_SECONDS,
    )
logger.info('SHA256, UUID4 session token checker created')

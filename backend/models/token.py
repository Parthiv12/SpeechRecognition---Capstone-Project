from pydantic import BaseModel
from dotenv import load_dotenv
from datetime import datetime, timedelta, timezone
from jose import jwt, JWTError
import os

#Entire file implemented by Ariq Chowdhury

load_dotenv()

# Pydantic Models
#Required fields to create access and refresh tokens (JWT Authentication)
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

#Creation of tokens
class CreateToken:
    
    def create_access_token(data: dict, expires_minutes: int = os.environ['ACCESS_TOKEN_EXPIRE_MINUTES']) -> str:
        to_encode = data.copy()
        expire = datetime.now(timezone.utc) + timedelta(minutes=int(expires_minutes))
        to_encode.update({"exp": expire})
        return jwt.encode(to_encode, os.environ['SECRET_KEY'], algorithm=os.environ['ALGORITHM'])

    def create_refresh_token(data: dict, expires_days: int = os.environ['REFRESH_TOKEN_EXPIRE_DAYS']) -> str:
        to_encode = data.copy()
        expire = datetime.now(timezone.utc) + timedelta(days=int(expires_days))
        to_encode.update({"exp": expire})
        return jwt.encode(to_encode, os.environ['REFRESH_SECRET_KEY'], algorithm=os.environ['ALGORITHM'])
    

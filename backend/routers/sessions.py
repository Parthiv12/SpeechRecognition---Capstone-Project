#file made by Sarah
from backend.services.session_service import *
from backend.models.models import *
from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordBearer

router = APIRouter()

oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login") 

@router.post("/sessions", response_model=CreateSessionResponse)
def create_session(session: CreateSession, token: str = Depends(oauth2)):
    service = CreateSessionService(token, session)
    return service.create_session()
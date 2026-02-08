from services.auth_service import *
from models.models import *
from fastapi import HTTPException, status, APIRouter

router = APIRouter()

@router.post('/register', response_model=RegistrationResponse)
def register(user: Registration):
    services = UserRegistrationService(user)
    register = services.register()
    if register == 2:
        raise HTTPException (
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already in use"    
        )
    elif register != 1: 
        raise HTTPException (
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=register    
        )
    return {
        "email": user.email
    }


@router.post('/login')
def login(user: Login):
    services = UserLoginService(user)
    login = services.login()
    if login is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or pass is incorrect")
    return login


@router.post('/refresh')
def refresh(refresh_token: str):
    services = RefreshService(refresh_token)
    refresh_service = services.refresh()
    return refresh_service
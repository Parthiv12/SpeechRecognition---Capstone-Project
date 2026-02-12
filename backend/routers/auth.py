from backend.services.auth_service import *
from backend.models.models import *
from fastapi import HTTPException, status, APIRouter

router = APIRouter()

@router.post('/register', response_model=RegistrationResponse)
def register(user: Registration):
    services = UserRegistrationService(user)
    register = services.register()
    if register == 2:
        raise HTTPException (
            status_code=status.HTTP_409_CONFLICT, #changed the error to distinguish from other potential sign up errors -sarah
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
async def login(user: Login):
    services = UserLoginService(user)
    login = services.login()
    if login is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or pass is incorrect")
    if not login.get("verified"):
        service = EmailVerificationService(user.email)
        await service.email_verification()
        return {"message": "Verificaiton required to login, another verification link has been sent to your email"}
    return login


@router.post('/refresh')
def refresh(refresh_token: str):
    services = RefreshService(refresh_token)
    refresh_service = services.refresh()
    return refresh_service
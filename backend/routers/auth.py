from backend.security import get_current_user
from backend.services.auth_service import *
from backend.models.models import *
from fastapi import HTTPException, status, APIRouter, Depends


#Entire file implemented by Ariq Chowdhury

router = APIRouter()


#Route for registration
@router.post('/register', response_model=RegistrationResponse)
def register(user: Registration):
    # Added by Angelo: avoid logging sensitive password fields
    print("REGISTRATION EMAIL: ", getattr(user, "email", None))

    services = UserRegistrationService(user)
    register = services.register()
    #Conditions passed from business logic functions that determine if a user has successfully registered or not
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

#Route for login
@router.post('/login')
async def login(user: Login):
    services = UserLoginService(user)
    login = services.login()
    #Conditions passed from business logic functions that determine if a user has successfully logged in or not
    if login is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or pass is incorrect")
    #Will not let a user log in if they have not verified their email.
    if not login.get("verified"):
        service = EmailVerificationService(user.email)
        await service.email_verification()
        #return {"message": "Verificaiton required to login, another verification link has been sent to your email"} commented this out -sarah
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail={"code": "EMAIL_NOT_VERIFIED"}) #added a specific code for front end purposes -sarah
    return login

#Route to get access token after posting refresh token
@router.post('/refresh')
def refresh(refresh_token: str):
    services = RefreshService(refresh_token)
    refresh_service = services.refresh()
    return refresh_service

@router.get("/me")
def me(current_user=Depends(get_current_user)):
    return {"email": getattr(current_user, "email", None) if not isinstance(current_user, dict) else current_user.get("email"),
            "current_user": current_user}

# Added by Angelo: change password route
@router.post("/change_password")
def change_password(payload: ChangePassword, current_user=Depends(get_current_user)):
    services = UserPasswordChangeService(current_user, payload)
    result = services.change_password()

    if result == 0:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect"
        )
    elif result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Password updated successfully"}

# Added by Angelo: delete account route (requires current password)
@router.post("/delete_account")
def delete_account(payload: DeleteAccount, current_user=Depends(get_current_user)):
    services = UserDeleteAccountService(current_user, payload)
    result = services.delete_account()

    if result == 0:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect"
        )
    elif result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Account deleted successfully"}
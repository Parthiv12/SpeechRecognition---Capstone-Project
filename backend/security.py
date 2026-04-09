from fastapi.security import OAuth2PasswordBearer
from fastapi import Depends
from backend.services.auth_service import *

oauth2 = OAuth2PasswordBearer(tokenUrl='auth/login')


# Calls current user information to be able to display their information.
# Ariq
def get_current_user(token: str = Depends(oauth2)):
    services = CurrentUserService(token)
    user = services.get_current_user()
    return user
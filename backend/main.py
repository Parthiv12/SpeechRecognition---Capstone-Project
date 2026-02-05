from typing import Union
from fastapi import FastAPI, HTTPException, status, Depends
from fastapi.security import OAuth2PasswordBearer
from services.auth_service import *
from routers import auth
from models.models import *


app = FastAPI()
oauth2 = OAuth2PasswordBearer(tokenUrl='auth/login')

app.include_router(auth.router, prefix='/auth')

#Testing home page (need jwt auth)
#Move this code later

def get_current_user(token: str = Depends(oauth2)):
    services = CurrentUserService(token)
    user = services.get_current_user()
    return user

@app.get('/home', response_model=GetUser)
def home(current_user: GetUser = Depends(get_current_user)):
    return current_user

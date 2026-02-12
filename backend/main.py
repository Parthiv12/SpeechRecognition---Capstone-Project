from typing import Union
from fastapi import FastAPI, HTTPException, status, Depends
from fastapi.security import OAuth2PasswordBearer
from backend.services.auth_service import *
from backend.routers import auth, email
from backend.models.models import *
from fastapi.middleware.cors import CORSMiddleware

#Implemented by Ariq Chowdhury
app = FastAPI()
oauth2 = OAuth2PasswordBearer(tokenUrl='auth/login')


origins = [
    "http://localhost:8081",
    "https://localhost"
]

#Allows connection to frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=['*']
)

#Routes 
app.include_router(auth.router, prefix='/auth')
app.include_router(email.router, prefix='')

#Testing home page (need jwt auth)
#Move this code later

#Will be moved later, but this function calls current user to be able to display their information.
def get_current_user(token: str = Depends(oauth2)):
    services = CurrentUserService(token)
    user = services.get_current_user()
    return user

#Protected Route, only can be accessed by logged in user
@app.get('/home', response_model=GetUser)
def home(current_user: GetUser = Depends(get_current_user)):
    return current_user

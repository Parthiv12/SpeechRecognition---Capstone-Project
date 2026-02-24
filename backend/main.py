from typing import Union
from fastapi import FastAPI, HTTPException, status, Depends, WebSocket
from fastapi.security import OAuth2PasswordBearer
from backend.services.auth_service import *
from backend.routers import auth, email, sessions, reference_passages
from backend.models.models import *
from fastapi.middleware.cors import CORSMiddleware

from fastapi.staticfiles import StaticFiles #added by Sarah
import os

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
app.include_router(sessions.router, prefix='') #added sessions router -Sarah
app.include_router(reference_passages.router) #added reference passages router -sarah

#for uploaded reference audio -sarah
os.makedirs("backend/uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="backend/uploads"), name="uploads")

#Testing home page (need jwt auth)ß
#Move this code later

#Testing websocket (for live word evaluation)
@app.websocket("/ws/test")
async def testing(ws: WebSocket):
    await ws.accept()
    print("Connected to user recording audio")
    
    while True:
        data = await ws.receive_bytes()
        print("Received chunk size: ", len(data))


#Will be moved later, but this function calls current user to be able to display their information.
def get_current_user(token: str = Depends(oauth2)):
    services = CurrentUserService(token)
    user = services.get_current_user()
    return user

#Protected Route, only can be accessed by logged in user
@app.get('/home', response_model=GetUser)
def home(current_user: GetUser = Depends(get_current_user)):
    return current_user

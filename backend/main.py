from typing import Union
from fastapi import FastAPI, HTTPException, status, Depends
from fastapi.security import OAuth2PasswordBearer
from backend.services.auth_service import *
from backend.routers import auth, email, sessions, reference_passages, record, home, evaluation, ocr
from backend.models.models import *
from fastapi.middleware.cors import CORSMiddleware

from fastapi.staticfiles import StaticFiles #added by Sarah
import os
# from backend.seed_base_passages import seed_base_passages

#Implemented by Ariq Chowdhury
app = FastAPI()
oauth2 = OAuth2PasswordBearer(tokenUrl='auth/login')


origins = [
    "http://localhost:8081",
    "https://localhost",
    "https://parotidean-unfiscally-charlott.ngrok-free.dev",
]

#Allows connection to frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=['*']
)


"""
#Seed base passages on startupi 
@app.on_event("startup")
def startup_event():
    print("Running base passage seeding...")
    seed_base_passages()
"""
#Routes 
app.include_router(auth.router, prefix='/auth')
app.include_router(email.router, prefix='')
app.include_router(home.router, prefix='')
app.include_router(record.router, prefix='/record')
app.include_router(evaluation.router, prefix='')
app.include_router(ocr.router, prefix='')
app.include_router(sessions.router, prefix='') #added sessions router -Sarah
app.include_router(reference_passages.router) #added reference passages router -sarah

#for uploaded reference audio -sarah
os.makedirs("backend/uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="backend/uploads"), name="uploads")

os.makedirs("backend/user_audio_upload", exist_ok=True)
app.mount("/user_audio_upload", StaticFiles(directory="backend/user_audio_upload"), name="user_audio_upload")
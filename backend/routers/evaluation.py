from backend.services.auth_service import *
from backend.services.attempt_service import *
from backend.routers.home import *
from backend.models.models import *
from backend.main import *
from backend.security import *
from fastapi import HTTPException, status, APIRouter, WebSocket, UploadFile, File
from fastapi.responses import HTMLResponse
import uuid
import os


import time


router = APIRouter()

# call mfa and ffmepg here

@router.post("/evaluate")
async def evaluate(audio: UploadFile = File(...), _: str = Depends(get_current_user)):
    filename = f"{uuid.uuid4()}.m4a"
    content = await audio.read()
    print("filename in eval: ", filename)
    time.sleep(5)
    
    return {"message": "success in evaluation"}
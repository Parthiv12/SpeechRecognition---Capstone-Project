#file made by Sarah
from backend.services.reference_passage_service import *
from backend.models.models import *
from fastapi import APIRouter, Depends, UploadFile, File, Form
from fastapi.security import OAuth2PasswordBearer

router = APIRouter()

oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login")

@router.post("/reference_passages/upload_custom", response_model=UploadCustomPassageResponse)
async def upload_custom_passage(
    session_id: int = Form(...),
    title: str = Form(...),
    passage_text: str = Form(...),
    audio_file: UploadFile = File(...),
    token: str = Depends(oauth2),
):
    service = UploadCustomPassageService(token, session_id, title, passage_text, audio_file)
    return await service.upload_custom_passage()
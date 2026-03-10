from backend.services.auth_service import *
from backend.services.attempt_service import *
from backend.routers.home import *
from backend.models.models import *
from backend.main import *
from backend.security import *
from fastapi import APIRouter, UploadFile, File, Form
from backend.services.audio_preprocess_service import *
from backend.services.user_audio_service import *



ALLOWED_EXTENSIONS = {"wav", "mp3", "m4a", "aac"}
MAX_BYTES = 10 * 1024 * 1024  

router = APIRouter()

# call mfa and ffmepg here

@router.post("/evaluate")
async def evaluate(
    audio: UploadFile = File(...), 
    _: str = Depends(get_current_user),
    language_code: str = Form(...),
    passage_text: str = Form(...),
    reference_passage_id: str = Form(...),
    session_id: str = Form(...)
    ):

    service = UserAudioService(audio=audio, language=language_code, passage_text=passage_text, reference_passage_id=reference_passage_id, session_id=session_id)
    #await service.preprocessAndAlign()
    result = await service.preprocessAndAlign() #added -sarah
    return result #added -sarah

    #return word evaluation in this
    return {"message": "success in evaluation"}
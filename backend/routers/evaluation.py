from backend.services.auth_service import *
from backend.services.attempt_service import *
from backend.routers.home import *
from backend.models.models import *
from backend.main import *
from backend.security import *
from fastapi import APIRouter, UploadFile, File, Form
from backend.services.audio_preprocess_service import *
from backend.services.user_audio_service import *
from backend.services.attempt_service import *

#Implemented by Ariq Chowdhury

router = APIRouter()

#Preprocesses user audio with FFMpeg
#Aligns user audio with passage text
#Sends user audio to gop service for scoring

@router.post("/evaluate")
async def evaluate(
    audio: UploadFile = File(...), 
    _: str = Depends(get_current_user),
    language_code: str = Form(...),
    passage_text: str = Form(...),
    reference_passage_id: str = Form(...),
    session_id: str = Form(...)
    ):
    try:
        service = UserAudioService(audio=audio, language=language_code, passage_text=passage_text, reference_passage_id=reference_passage_id, session_id=session_id)
<<<<<<< HEAD
        final_score = await service.preprocessAndAlign()
        #Attempt id used to update score 
        return {"final_score": final_score } 
=======
        final_score = await service.preprocessAndAlign()  
        #Attempt id used to update score 
        return {"final_score": final_score }  
        #result = await service.preprocessAndAlign() #added -sarah
        #return result 
>>>>>>> origin/frontend-test
        # update_score = AttemptService(attempt_id)
    except HTTPException as http_error:
        print("HTTPException: ", http_error)
        raise http_error


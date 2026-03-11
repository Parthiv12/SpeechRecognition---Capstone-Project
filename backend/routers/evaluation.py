import time
import traceback

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from backend.security import get_current_user
from backend.services.user_audio_service import UserAudioService

from backend.security import get_current_user
from backend.services.user_audio_service import UserAudioService
router = APIRouter()


#Implemented by Ariq Chowdhury
# Sarah added the original evaluate route and service structure.
# Added by Angelo: import cleanup, timing/debug prints, exception handling,
# and final_score response handling.

#Preprocesses user audio with FFMpeg
#Aligns user audio with passage text
#Sends user audio to gop service for scoring
@router.post("/evaluate")
async def evaluate(
    audio: UploadFile = File(...),
    _: str = Depends(get_current_user),
    language_code: str = Form(...),
    passage_text: str = Form(""),
    reference_passage_id: str = Form(...),
    session_id: str = Form(...),
):
    started = time.time()
    print("ENTERED /evaluate route")

    try:
        service = UserAudioService(
            audio=audio,
            language=language_code,
            passage_text=passage_text,
            reference_passage_id=reference_passage_id,
            session_id=session_id,
        )
        final_score = await service.preprocessAndAlign()
        print(f"/evaluate finished in {time.time() - started:.2f}s")
        return {"final_score": final_score}

    except HTTPException as http_error:
        print("HTTPException in /evaluate:", http_error.detail)
        print(f"/evaluate failed in {time.time() - started:.2f}s")
        raise http_error

    except Exception as e:
        print("UNHANDLED /evaluate ERROR:", repr(e))
        traceback.print_exc()
        print(f"/evaluate crashed in {time.time() - started:.2f}s")
        raise HTTPException(status_code=500, detail="Unhandled evaluation error")

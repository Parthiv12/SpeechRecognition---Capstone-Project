from backend.services.auth_service import *
from backend.services.attempt_service import *
from backend.routers.home import *
from backend.models.models import *
from backend.main import *
from backend.security import *
from fastapi import HTTPException, APIRouter, UploadFile, File, Request
from fastapi.responses import HTMLResponse
import uuid
import os
from backend.db_connection.db import get_conn


router = APIRouter()

#Router to insert row into attempts table when user goes on recording screen.
@router.post("/insert_attempt")
def insert_attempt(attempt: InsertAttempt, current_user: GetUser = Depends(get_current_user)):
    service = AttemptService(attempt, current_user.id)
    attemptid = service.insert_attempt()
    return attemptid

#Router to upload user audio to backend/user_audio_upload
@router.post("/upload_user_audio")
async def upload_user_audio(request: Request, file: UploadFile = File(...), attempt_id: int = None):
    if attempt_id is None:
        raise HTTPException(status_code=400, detail="Missing attempt_id")
    filename = f"{uuid.uuid4()}.m4a"
    path = os.path.join("backend/user_audio_upload", filename)
    content = await file.read()
    with open(path, "wb") as f:
        f.write(content)
    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                UPDATE attempts
                SET user_audio = %s, user_audio_url = %s
                WHERE id = %s
                """,
                (f"/user_audio_upload/{filename}", f"/user_audio_upload/{filename}", attempt_id)
            )
        conn.commit()
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update user_audio: {e}")
    base_url = str(request.base_url).rstrip("/")
    return {
        "audio_url": f"{base_url}/user_audio_upload/{filename}"
    }
    
    

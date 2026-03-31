from backend.services.auth_service import *
from backend.services.attempt_service import *
from backend.routers.home import *
from backend.models.models import *
from backend.main import *
from backend.security import *
from fastapi import HTTPException, status, APIRouter, WebSocket, UploadFile, File, Request
from fastapi.responses import HTMLResponse
import uuid
import os


router = APIRouter()

#Testing websocket (for live word evaluation)
@router.websocket("/audio_stream")
async def audio_stream(ws: WebSocket):
    token = ws.query_params.get("token")
    if not token:
        await ws.close(code=1008)
        return 
    try:
        payload = jwt.decode(
            token,
            os.environ['SECRET_KEY'],
            algorithms=[os.environ['ALGORITHM']]
        )
    except:
        await ws.close(code=1008)
        return 
    
    await ws.accept()
    print("Connected to user recording audio")
    try:
        while True:
            data = await ws.receive_bytes()
            print("Received chunk size: ", len(data))
    except:
        print("Websocket disconnected")
        
@router.post("/insert_attempt")
def insert_attempt(attempt: InsertAttempt, current_user: GetUser = Depends(get_current_user)):
    service = AttemptService(attempt, current_user.id)
    attemptid = service.insert_attempt()
    print("inside route this is being returned: ", attemptid)
    return attemptid

from backend.db_connection.db import get_conn

@router.post("/upload_user_audio")
async def upload_user_audio(request: Request, file: UploadFile = File(...), attempt_id: int = None):
    if attempt_id is None:
        raise HTTPException(status_code=400, detail="Missing attempt_id")
    filename = f"{uuid.uuid4()}.m4a"
    path = os.path.join("backend/user_audio_upload", filename)
    content = await file.read()
    with open(path, "wb") as f:
        f.write(content)
    # Update the user_audio in the database (standardized)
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
    
    

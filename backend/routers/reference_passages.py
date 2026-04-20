# This file defines API routes for managing reference passages in the SpeechMatch backend.
#
# It connects frontend requests to backend services, including:
# - Retrieving available reference passages
# - Uploading custom passages (synchronous and async job-based flows)
# - Checking for duplicate passage titles
# - Deleting user-created passages
#
# Sarah implemented the core reference passage flow.
# Angelo implemented the async job-based upload and status tracking routes.
# Parthiv contributed to deletion and duplicate passage title handling logic.

from backend.services.reference_passage_service import *
from backend.models.models import *
from fastapi import APIRouter, Depends, UploadFile, File, Form, BackgroundTasks, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

router = APIRouter()

oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login")

# Added by Parthiv
@router.get("/reference_passages")
def get_library_passages(
    session_id: int,
    token: str = Depends(oauth2),
):
    service = GetLibraryPassagesService(token, session_id)
    return service.get_library_passages()

# Added by Parthiv
@router.delete("/reference_passages/{reference_passage_id}")
def delete_custom_reference_passage(
    reference_passage_id: int,
    token: str = Depends(oauth2),
):
    service = DeleteCustomPassageService(token, reference_passage_id)
    return service.delete_custom_passage()

# Added by Sarah: handles custom passage upload (validation, preprocessing, Azure analysis, and database storage)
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

# Added by Parthiv
@router.get("/reference_passages/upload_custom/title_exists")
def custom_passage_title_exists(
    session_id: int,
    title: str,
    token: str = Depends(oauth2),
):
    user_id = get_user_id_from_token(token)

    conn = get_conn()
    try:
        ensure_deleted_at_column(conn)
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT 1
                FROM sessions
                WHERE id = %s AND user_id = %s
                """,
                (session_id, user_id),
            )
            if cursor.fetchone() is None:
                raise HTTPException(status_code=404, detail="Session not found")

            cursor.execute(
                """
                SELECT 1
                FROM reference_passages
                WHERE owner_user_id = %s
                  AND source = 'user'
                  AND deleted_at IS NULL
                  AND LOWER(TRIM(title)) = LOWER(TRIM(%s))
                LIMIT 1
                """,
                (user_id, title),
            )
            exists = cursor.fetchone() is not None
        return {"exists": exists}
    finally:
        release_conn(conn)

# Added by Angelo: starts async upload/preprocess/alignment job and returns job id
@router.post("/reference_passages/upload_custom/start", response_model=UploadJobCreateResponse)
async def start_upload_custom_passage(
    background_tasks: BackgroundTasks,
    session_id: int = Form(...),
    title: str = Form(...),
    passage_text: str = Form(...),
    audio_file: UploadFile = File(...),
    token: str = Depends(oauth2),
):
    service = UploadCustomPassageJobService(token, session_id, title, passage_text, audio_file)
    return await service.start_job(background_tasks)

# Added by Angelo: returns current backend processing stage for upload job
@router.get("/reference_passages/upload_custom/status/{job_id}", response_model=UploadJobStatusResponse)
def get_upload_custom_passage_status(
    job_id: str,
    token: str = Depends(oauth2),
):
    service = UploadCustomPassageJobService(token)
    return service.get_status(job_id)

# Added by Parthiv
@router.delete("/reference_passages/{reference_passage_id}")
def delete_custom_passage(
    reference_passage_id: int,
    token: str = Depends(oauth2),
):
    service = DeleteCustomPassageService(token, reference_passage_id)
    result = service.delete_custom_passage()

    if result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to delete custom passage",
        )

    return {"message": "Custom passage removed from library"}
#file made by Sarah
from backend.services.reference_passage_service import *
from backend.models.models import *
from fastapi import APIRouter, Depends, UploadFile, File, Form, BackgroundTasks, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

router = APIRouter()

oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login")

@router.get("/reference_passages")
def get_library_passages(
    session_id: int,
    token: str = Depends(oauth2),
):
    service = GetLibraryPassagesService(token, session_id)
    return service.get_library_passages()

@router.delete("/reference_passages/{reference_passage_id}")
def delete_custom_reference_passage(
    reference_passage_id: int,
    token: str = Depends(oauth2),
):
    service = DeleteCustomPassageService(token, reference_passage_id)
    return service.delete_custom_passage()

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
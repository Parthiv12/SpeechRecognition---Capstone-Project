from fastapi import APIRouter, UploadFile, File, HTTPException
from backend.services.ocr_service import extract_text_from_image

router = APIRouter()

@router.post("/ocr")
async def ocr_extract(image: UploadFile = File(...)):

    image_bytes = await image.read()

    try:
        text = extract_text_from_image(image_bytes)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {"text": text}
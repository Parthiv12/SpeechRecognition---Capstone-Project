from fastapi import APIRouter, UploadFile, File
from backend.services.ocr_service import extract_text_from_image

router = APIRouter()

@router.post("/ocr")
async def ocr_extract(image: UploadFile = File(...)):

    image_bytes = await image.read()

    text = extract_text_from_image(image_bytes)

    return {"text": text}
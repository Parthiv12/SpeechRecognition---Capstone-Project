import os
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from backend.services.ocr_service import extract_text_from_image

router = APIRouter()


def _allowed_ocr_langs() -> set[str]:
    raw = os.getenv("OCR_ALLOWED_LANGS", "eng,spa,eng+spa")
    return {item.strip() for item in raw.split(",") if item.strip()}

@router.post("/ocr")
async def ocr_extract(
    image: UploadFile = File(...),
    lang: str = Form(default=os.getenv("OCR_DEFAULT_LANG", "eng")),
):

    lang = (lang or os.getenv("OCR_DEFAULT_LANG", "eng")).strip()
    allowed = _allowed_ocr_langs()
    if lang not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported OCR lang '{lang}'. Allowed values: {', '.join(sorted(allowed))}",
        )

    image_bytes = await image.read()

    try:
        text = extract_text_from_image(image_bytes, lang=lang)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {"text": text}
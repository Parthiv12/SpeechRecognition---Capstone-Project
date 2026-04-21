# This file defines API routes for the OCR (Optical Character Recognition) functionality.
#
# It handles incoming image uploads from the frontend and passes them to the OCR service, including:
# - Validating requested OCR languages
# - Receiving image files via multipart/form-data
# - Logging request performance and success/failure rates
#
# Created and implemented by Parthiv.
import os
import logging
import time
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from backend.services.ocr_service import extract_text_from_image

router = APIRouter()
logger = logging.getLogger(__name__)


def _allowed_ocr_langs() -> set[str]:
    raw = os.getenv("OCR_ALLOWED_LANGS", "eng,spa,eng+spa")
    return {item.strip() for item in raw.split(",") if item.strip()}

@router.post("/ocr/{lang}")
@router.post("/ocr")
async def ocr_extract(
    image: UploadFile = File(...),
    lang: str | None = None,
    lang_form: str | None = Form(default=None),
):
    started_at = time.perf_counter()

    lang = (lang or lang_form or os.getenv("OCR_DEFAULT_LANG", "eng")).strip()
    allowed = _allowed_ocr_langs()
    if lang not in allowed:
        logger.warning(
            "OCR rejected: unsupported lang=%s filename=%s allowed=%s",
            lang,
            image.filename,
            ",".join(sorted(allowed)),
        )
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported OCR lang '{lang}'. Allowed values: {', '.join(sorted(allowed))}",
        )

    image_bytes = await image.read()
    logger.info(
        "OCR requested: lang=%s filename=%s bytes=%d",
        lang,
        image.filename,
        len(image_bytes),
    )

    try:
        text = extract_text_from_image(image_bytes, lang=lang)
    except RuntimeError as exc:
        elapsed_ms = (time.perf_counter() - started_at) * 1000
        logger.exception(
            "OCR failed: lang=%s filename=%s duration_ms=%.1f",
            lang,
            image.filename,
            elapsed_ms,
        )
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    elapsed_ms = (time.perf_counter() - started_at) * 1000
    logger.info(
        "OCR success: route=/ocr lang=%s tag=/ocr %s filename=%s text_len=%d duration_ms=%.1f",
        lang,
        lang,
        image.filename,
        len(text),
        elapsed_ms,
    )

    return {"text": text}
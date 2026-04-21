# This file provides the core OCR processing logic using Tesseract.
#
# It handles the direct interaction with the Tesseract OCR engine, including:
# - Resolving the Tesseract executable path across environments
# - Preprocessing uploaded images using OpenCV (grayscale, denoising, thresholding)
# - Extracting and cleaning text from images based on requested languages
#
# Created and implemented by Parthiv.
import pytesseract
import cv2
import numpy as np
import re
import os
import shutil
from pathlib import Path
from dotenv import load_dotenv


ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)


def _resolve_tesseract_cmd() -> str | None:
    env_cmd = os.getenv("TESSERACT_CMD")
    if env_cmd and Path(env_cmd).exists():
        return env_cmd

    path_cmd = shutil.which("tesseract")
    if path_cmd:
        return path_cmd

    local_app_data = os.getenv("LOCALAPPDATA", "")
    candidates = [
        Path(local_app_data) / "Programs" / "Tesseract-OCR" / "tesseract.exe",
        Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"),
        Path(r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe"),
    ]

    for candidate in candidates:
        if candidate.exists():
            return str(candidate)

    return None


def _resolve_tessdata_prefix(tesseract_cmd: str | None) -> str | None:
    env_prefix = os.getenv("TESSDATA_PREFIX")
    if env_prefix and Path(env_prefix).exists():
        return env_prefix

    if tesseract_cmd:
        cmd_path = Path(tesseract_cmd)
        candidate = cmd_path.parent / "tessdata"
        if candidate.exists():
            return str(candidate)

    return None


def _configure_tesseract() -> None:
    cmd = _resolve_tesseract_cmd()
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd

    tessdata_prefix = _resolve_tessdata_prefix(cmd)
    if tessdata_prefix:
        os.environ["TESSDATA_PREFIX"] = tessdata_prefix


_configure_tesseract()


def extract_text_from_image(image_bytes: bytes, lang: str = "eng") -> str:
    _configure_tesseract()

    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    if img is None:
        return ""

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.GaussianBlur(gray, (3, 3), 0)
    thresh = cv2.threshold(denoised, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]

    try:
        text = pytesseract.image_to_string(thresh, lang=lang, config="--oem 3 --psm 6")
    except pytesseract.pytesseract.TesseractNotFoundError as exc:
        raise RuntimeError(
            "Tesseract OCR engine not found. Install Tesseract and set TESSERACT_CMD in backend/.env or add tesseract to PATH."
        ) from exc
    except pytesseract.pytesseract.TesseractError as exc:
        raise RuntimeError(
            f"OCR failed for lang='{lang}'. Ensure language data is installed (e.g., spa.traineddata for Spanish)."
        ) from exc

    # basic cleanup
    text = text.replace("\n", " ")
    text = re.sub(r"\s+", " ", text).strip()

    return text
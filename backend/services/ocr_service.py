import pytesseract
import cv2
import numpy as np
import re

# tell pytesseract where tesseract is installed
pytesseract.pytesseract.tesseract_cmd = r"C:\Users\Akhila\AppData\Local\Programs\Tesseract-OCR\tesseract.exe"


def extract_text_from_image(image_bytes):

    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    if img is None:
        return ""

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.GaussianBlur(gray, (3, 3), 0)
    thresh = cv2.threshold(denoised, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]

    text = pytesseract.image_to_string(thresh, config="--oem 3 --psm 6")

    # basic cleanup
    text = text.replace("\n", " ")
    text = re.sub(r"\s+", " ", text).strip()

    return text
from __future__ import annotations

import json
import os
import wave
from typing import Any, Dict, List

from fastapi import HTTPException


class TranscriptionService:
    """
    Offline word-level transcription using Vosk.

    Expected env vars if you want explicit local models:
      - VOSK_EN_MODEL
      - VOSK_ES_MODEL

    If those are not set, the service falls back to Vosk language shortcuts.
    """

    def __init__(self, language_code: str):
        self.language_code = (language_code or "").strip().upper()

    def transcribe(self, audio_wav_path: str) -> Dict[str, Any]:
        try:
            from vosk import KaldiRecognizer, Model, SetLogLevel
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail=(
                    "Vosk is not installed on the backend. "
                    "Run `pip install vosk` and configure a Vosk model."
                ),
            ) from exc

        if not os.path.exists(audio_wav_path):
            raise HTTPException(status_code=400, detail="Processed audio file not found for transcription.")

        SetLogLevel(-1)

        with wave.open(audio_wav_path, "rb") as wf:
            if wf.getnchannels() != 1 or wf.getsampwidth() != 2 or wf.getcomptype() != "NONE":
                raise HTTPException(
                    status_code=400,
                    detail="Processed audio must be mono 16-bit PCM WAV before Vosk transcription.",
                )

            model = self._load_model(Model)
            rec = KaldiRecognizer(model, wf.getframerate())
            rec.SetWords(True)
            rec.SetPartialWords(False)

            segments: List[Dict[str, Any]] = []
            while True:
                data = wf.readframes(4000)
                if len(data) == 0:
                    break
                if rec.AcceptWaveform(data):
                    payload = self._safe_load_json(rec.Result())
                    if payload:
                        segments.append(payload)

            final_payload = self._safe_load_json(rec.FinalResult())
            if final_payload:
                segments.append(final_payload)

        words: List[Dict[str, Any]] = []
        texts: List[str] = []
        for seg in segments:
            text = (seg.get("text") or "").strip()
            if text:
                texts.append(text)
            for item in seg.get("result", []) or []:
                word = (item.get("word") or "").strip()
                if not word:
                    continue
                words.append(
                    {
                        "word": word,
                        "start": float(item.get("start", 0.0)),
                        "end": float(item.get("end", 0.0)),
                        "confidence": float(item.get("conf", item.get("confidence", 0.0))),
                    }
                )

        full_text = " ".join(texts).strip()
        if not full_text and words:
            full_text = " ".join(w["word"] for w in words).strip()

        return {
            "engine": "vosk",
            "text": full_text,
            "words": words,
        }

    def _load_model(self, model_cls):
        if self.language_code in ("EN", "ENG", "ENGLISH"):
            model_path = os.environ.get("VOSK_EN_MODEL")
            if model_path and os.path.exists(model_path):
                return model_cls(model_path)
            return model_cls(lang="en-us")

        if self.language_code in ("ES", "SPA", "SPANISH"):
            model_path = os.environ.get("VOSK_ES_MODEL")
            if model_path and os.path.exists(model_path):
                return model_cls(model_path)
            return model_cls(lang="es")

        raise HTTPException(status_code=400, detail=f"No Vosk model configured for language {self.language_code}")

    def _safe_load_json(self, raw: str) -> Dict[str, Any]:
        if not raw:
            return {}
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else {}
        except Exception:
            return {}
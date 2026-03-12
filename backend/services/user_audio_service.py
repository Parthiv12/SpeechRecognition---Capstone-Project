from __future__ import annotations

import json
import os
import time
import uuid
from typing import Any, Dict, Optional

from fastapi import HTTPException, status

from backend.db_connection.db import get_conn, release_conn
from backend.services.audio_preprocess_service import AudioPreprocessService
from backend.services.final_scoring_service import FinalScoringService
from backend.services.gop_service import GOPService
from backend.services.mfa_service import MFAService
from backend.services.transcription_service import TranscriptionService

#Implemented by Ariq Chowdhury
#Angelo edited entire file with updates

#Service class for preprocessing, aligning and gop service for user audio
class UserAudioService:
    def __init__(self, audio, filename, language, passage_text, session_id, reference_passage_id, job_id=None):
        self.__audio = audio
        self.filename = filename
        self.__session_id = int(session_id)
        self.__reference_passage_id = int(reference_passage_id)
        self.ALLOWED_EXTENSIONS = {"wav", "mp3", "m4a", "aac"}
        self.MAX_BYTES = 10 * 1024 * 1024
        self.language = language
        self.passage_text = passage_text or ""
        self.job_id = job_id

    
    async def preprocessAndAlign(self):
        try:
            return await self.__preprocess()
        except Exception as e:
            print("BACKGROUND EVALUATION ERROR:", e)
            if self.job_id:
                self._update_job(100, "failed")
            return 

    
    def _update_job(self, progress, status="processing"):

        if not self.job_id:
            return

        conn = get_conn()
        try:
            conn.autocommit = True
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    UPDATE evaluation_jobs
                    SET progress=%s, status=%s
                    WHERE id=%s
                    """,
                    (progress, status, self.job_id),
                )
            conn.commit()
        finally:
            release_conn(conn)

    def __gop(self, conn, alignment_json, processed_abs_path, attempt_id, attempt_alignment_id):
        gop = GOPService(language_code=self.language)
        gop_result = gop.extract_gop_features(
            audio_wav_path=processed_abs_path,
            alignment_json=alignment_json,
        )

        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO attempt_gop
                (attempt_id, attempt_alignment_id, gop_scores_jsonb, feature_matrix_jsonb, kaldi_model_used)
                VALUES (%s, %s, %s::jsonb, %s::jsonb, %s)
                ON CONFLICT (attempt_id)
                DO UPDATE SET
                    attempt_alignment_id = EXCLUDED.attempt_alignment_id,
                    gop_scores_jsonb = EXCLUDED.gop_scores_jsonb,
                    feature_matrix_jsonb = EXCLUDED.feature_matrix_jsonb,
                    kaldi_model_used = EXCLUDED.kaldi_model_used,
                    created_at = CURRENT_TIMESTAMP;
                """,
                (
                    attempt_id,
                    attempt_alignment_id,
                    json_dumps(gop_result["gop_scores"]),
                    json_dumps(gop_result["feature_matrix"]),
                    gop_result["kaldi_model_used"],
                ),
            )

        return attempt_id

    async def __preprocess(self):
        started_total = time.time()

        filename = self.filename or ""
        ext = filename.split(".")[-1].lower()
        if ext not in self.ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail="Invalid audio format (WAV, MP3, M4A, AAC)")

        content = self.__audio
        if len(content) > self.MAX_BYTES:
            raise HTTPException(status_code=400, detail="Audio file too large (max 10MB)")

        tmp_dir = os.path.join("backend", "user_audio_upload", "tmp")
        os.makedirs(tmp_dir, exist_ok=True)

        tmp_name = f"{uuid.uuid4().hex}.{ext}"
        tmp_abs_path = os.path.join(tmp_dir, tmp_name)
        with open(tmp_abs_path, "wb") as f:
            f.write(content)

        uploads_dir = os.path.join("backend", "user_audio_upload")
        os.makedirs(uploads_dir, exist_ok=True)

        out_base = uuid.uuid4().hex
        pre = AudioPreprocessService()

        t0 = time.time()
        processed_abs_path, _vad = pre.preprocess_reference_audio(
            input_path=tmp_abs_path,
            output_dir=uploads_dir,
            output_basename=out_base,
        )
        self._update_job(20)
        print("updated job to 20")
        print(f"TIMING preprocess_reference_audio: {time.time() - t0:.2f}s")

        processed_filename = os.path.basename(processed_abs_path)
        processed_audio_url = f"/user_audio_upload/{processed_filename}"
        print("processed audio url: ", processed_audio_url)

        conn = get_conn()
        try:
            t0 = time.time()
            expected_text = self._load_expected_passage_text(conn)
            print(f"TIMING load_expected_text: {time.time() - t0:.2f}s")

            t0 = time.time()
            transcript_payload = self._run_transcription_best_effort(processed_abs_path)
            self._update_job(35)
            print("updated job to 35")
            print(f"TIMING transcription: {time.time() - t0:.2f}s")

            mfa = MFAService(language_code=self.language)
            try:
                t0 = time.time()
                alignment_json = mfa.run_alignment(
                    audio_wav_path=processed_abs_path,
                    transcript_text=expected_text,
                )
                self._update_job(60)
                print("job updated to 60")
                print(f"TIMING MFA alignment: {time.time() - t0:.2f}s")
            except Exception as e:
                print("MFA ERROR: ", e)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Error running MFA",
                )

            t0 = time.time()
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO attempts
                    (session_id, reference_passage_id, user_audio_url, attempt_number)
                    VALUES (%s, %s, %s, (
                        SELECT COALESCE(MAX(attempt_number), 0) + 1
                        FROM attempts
                        WHERE session_id = %s
                    ))
                    RETURNING id;
                    """,
                    (
                        self.__session_id,
                        self.__reference_passage_id,
                        processed_filename,
                        self.__session_id,
                    ),
                )
                attempt_id = cursor.fetchone()[0]
                print("ATTEMPT ID: ", attempt_id)
                self._update_job(70)
                print("updated job to 70")
            print(f"TIMING insert_attempt: {time.time() - t0:.2f}s")

            # #Insert audio
            # audio_id = cursor.fetchone()[0]

            phones_tier = next(
                (
                    t
                    for t in alignment_json.get("tiers", [])
                    if (t.get("name") or "").strip().lower() in ("phones", "phonemes")
                ),
                None,
            )

            phoneme_sequence = None
            if phones_tier:
                phoneme_sequence = " ".join(
                    (it.get("label") or "").strip()
                    for it in phones_tier.get("intervals", [])
                    if (it.get("label") or "").strip()
                ) or None

                #fail if there are no phones
                if not phoneme_sequence:
                    raise HTTPException(status_code=400, detail="MFA output missing phones")

            t0 = time.time()
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO attempt_alignment
                    (attempt_id, phoneme_sequence, alignment_timestamps, model_used)
                    VALUES (%s, %s, %s::jsonb, %s)
                    RETURNING id;
                    """,
                    (
                        attempt_id,
                        phoneme_sequence,
                        json_dumps(alignment_json),
                        f"MFA-{self.language}",
                    ),
                )
                attempt_alignment_id = cursor.fetchone()[0]
                self._update_job(80)
                print("job 80")
                conn.commit()
                print("attempt alignment id: ", attempt_alignment_id)
            print(f"TIMING insert_attempt_alignment: {time.time() - t0:.2f}s")

            t0 = time.time()
            self.__gop(conn, alignment_json, processed_abs_path, attempt_id, attempt_alignment_id)
            self._update_job(90)
            print("job 90")
            print(f"TIMING GOP extraction: {time.time() - t0:.2f}s")

            t0 = time.time()
            final_score = FinalScoringService(
                attempt_id=attempt_id,
                transcript_payload=transcript_payload,
                expected_passage_text=expected_text,
                conn=conn,
            ).score_attempt()
            self._update_job(100)
            print("job 100")
            print(f"TIMING final_scoring: {time.time() - t0:.2f}s")
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    UPDATE evaluation_jobs
                    SET progress=100,
                        status='done',
                        final_score_json=%s
                    WHERE id=%s
                    """,
                    (json.dumps(final_score), self.job_id)
                )
            conn.commit()
            
            print(f"TIMING TOTAL evaluate pipeline: {time.time() - started_total:.2f}s")
            return final_score

        except Exception as e:
            conn.rollback()
            print("ERROR IN USER AUDIO SERVICE: ", e)
            raise
        finally:
            release_conn(conn)
            if os.path.exists(tmp_abs_path):
                os.remove(tmp_abs_path)

    def _load_expected_passage_text(self, conn) -> str:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT passage_text
                FROM reference_passages
                WHERE id = %s
                """,
                (self.__reference_passage_id,),
            )
            row = cursor.fetchone()

        if row and (row[0] or "").strip():
            return row[0].strip()

        if (self.passage_text or "").strip():
            return self.passage_text.strip()

        raise HTTPException(status_code=404, detail="Reference passage text not found.")

    def _run_transcription_best_effort(self, processed_abs_path: str) -> Optional[Dict[str, Any]]:
        try:
            service = TranscriptionService(language_code=self.language)
            payload = service.transcribe(processed_abs_path)
            if not payload.get("words") and not payload.get("text"):
                return None
            return payload
        except HTTPException as exc:
            print("Transcription skipped:", exc.detail)
            return None
        except Exception as exc:
            print("Transcription skipped due to unexpected error:", exc)
            return None


def json_dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)
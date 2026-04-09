#file for validating and inserting user uploaded custom passage information into respective tables by sarah 
#Angelo and parthiv added one or more classes to this file, see below
from backend.db_connection.db import *
from backend.models.models import *
from fastapi import HTTPException, status, UploadFile, BackgroundTasks
import os
from jose import jwt
import uuid
import json

import asyncio
from backend.services.azure_service import run_azure_on_reference

#import tempfile 
from backend.services.audio_preprocess_service import AudioPreprocessService
from backend.services.mfa_service import MFAService
from backend.services.gop_service import GOPService

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".aac"}
MAX_BYTES = 10 * 1024 * 1024  
PASSG_MAX_CHARS = 500
TITLE_MAX_CHARS = 40
ARCHIVED_LANGUAGE_CODE = "__ARCHIVED__"

#toggle to turn MFA on or off during custom passage upload (for testing)
RUN_MFA_ON_UPLOAD = False
RUN_GOP_ON_UPLOAD = False


def get_user_id_from_token(token: str) -> int:
    try:
        payload = jwt.decode(
            token,
            os.environ["SECRET_KEY"],
            algorithms=[os.environ["ALGORITHM"]],
        )
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
        return int(user_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")


def ensure_deleted_at_column(conn):
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                ALTER TABLE public.reference_passages
                ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL
                """
            )
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_reference_passages_deleted_at
                ON public.reference_passages (deleted_at)
                """
            )
        conn.commit()
    except Exception as e:
        conn.rollback()
        print("Ensure deleted_at column Error:", repr(e))


def _normalize_title(title: str) -> str:
    return (title or "").strip().lower()


def _custom_passage_title_exists(conn, user_id: int, title: str) -> bool:
    normalized_title = _normalize_title(title)
    if not normalized_title:
        return False

    with conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT 1
            FROM reference_passages
            WHERE owner_user_id = %s
              AND source = 'user'
              AND deleted_at IS NULL
              AND LOWER(TRIM(title)) = %s
            LIMIT 1
            """,
            (user_id, normalized_title),
        )
        return cursor.fetchone() is not None

class GetLibraryPassagesService:
    def __init__(self, token: str, session_id: int):
        self.__token = token
        self.__session_id = session_id

    def get_library_passages(self):
        return self.__get_library_passages()

    def __get_user_id_from_token(self) -> int:
        return get_user_id_from_token(self.__token)

    def __get_library_passages(self):
        user_id = self.__get_user_id_from_token()
        conn = get_conn()

        try:
            ensure_deleted_at_column(conn)
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT EXISTS (
                        SELECT 1
                        FROM information_schema.columns
                        WHERE table_schema = 'public'
                          AND table_name = 'reference_passages'
                          AND column_name = 'deleted_at'
                    )
                    """
                )
                has_deleted_at = bool(cursor.fetchone()[0])

                cursor.execute(
                    """
                    SELECT 1
                    FROM sessions
                    WHERE id = %s AND user_id = %s
                    """,
                    (self.__session_id, user_id),
                )
                if cursor.fetchone() is None:
                    raise HTTPException(status_code=404, detail="Session not found")

                cursor.execute(
                    """
                    SELECT
                        rp.id,
                        rp.title,
                        rp.passage_text,
                        rp.language,
                        rp.source,
                        rp.difficulty,
                        ra.audio_url
                    FROM sessions s
                    JOIN reference_passages rp
                        ON UPPER(rp.language) = UPPER(s.language_code)
                    LEFT JOIN LATERAL (
                        SELECT audio_url
                        FROM reference_audio
                        WHERE reference_passage_id = rp.id
                        ORDER BY id DESC
                        LIMIT 1
                    ) ra ON TRUE
                    WHERE s.id = %s
                      AND s.user_id = %s
                                            AND (
                                                rp.source = 'system'
                                                OR (rp.source = 'user' AND rp.owner_user_id = %s)
                                            )
                    ORDER BY
                        CASE WHEN rp.source = 'user' THEN 0 ELSE 1 END,
                        rp.id DESC
                    """,
                    (self.__session_id, user_id, user_id),
                )
                rows = cursor.fetchall()

                return {
                    "passages": [
                        {
                            "reference_passage_id": row[0],
                            "title": row[1],
                            "passage_text": row[2],
                            "language_code": row[3],
                            "source": row[4],
                            "difficulty": row[5],
                            "audio_url": row[6],
                        }
                        for row in rows
                    ]
                }
        except HTTPException:
            raise
        except Exception as e:
            print("Get Library Passages Error:", repr(e))
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to fetch reference passages",
            )
        finally:
            release_conn(conn)


class DeleteCustomPassageService:
    def __init__(self, token: str, reference_passage_id: int):
        self.__token = token
        self.__reference_passage_id = reference_passage_id

    def delete_custom_passage(self):
        return self.__delete_custom_passage()

    def __get_user_id_from_token(self) -> int:
        return get_user_id_from_token(self.__token)

    def __delete_custom_passage(self):
        user_id = self.__get_user_id_from_token()
        conn = get_conn()

        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    UPDATE reference_passages
                    SET source = 'system',
                        owner_user_id = NULL,
                        language = %s
                    WHERE id = %s
                      AND owner_user_id = %s
                      AND source = 'user'
                    RETURNING id
                    """,
                    (ARCHIVED_LANGUAGE_CODE, self.__reference_passage_id, user_id),
                )

                row = cursor.fetchone()
                if row is None:
                    raise HTTPException(status_code=404, detail="Custom passage not found")

            conn.commit()
            return 1

        except HTTPException:
            conn.rollback()
            raise
        except Exception as e:
            conn.rollback()
            print("Delete Custom Passage Error:", repr(e))
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to delete custom passage",
            )
        finally:
            release_conn(conn)

class UploadCustomPassageService:

    def __init__(self, token: str, session_id: int, title: str, passage_text: str, audio_file: UploadFile):
        self.__token = token
        self.__session_id = session_id
        self.__title = title
        self.__passage_text = passage_text
        self.__audio_file = audio_file

    async def upload_custom_passage(self):
        return await self.__upload_custom_passage()

    #for rejecting request if token is invalid or missing 
    def __get_user_id_from_token(self) -> int:
        try:
            payload = jwt.decode(
                self.__token,
                os.environ["SECRET_KEY"],
                algorithms=[os.environ["ALGORITHM"]],
            )
            user_id = payload.get("sub")
            if user_id is None:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
            return int(user_id)
        except Exception:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    async def __upload_custom_passage(self):
        user_id = self.__get_user_id_from_token()

        title = (self.__title or "").strip()
        passage_text = (self.__passage_text or "").strip()

        if not title:
            raise HTTPException(status_code=400, detail="Title required")

        if not passage_text:
            raise HTTPException(status_code=400, detail="Passage text required")

        #Current 500 max character passage validation
        if len(title) > TITLE_MAX_CHARS: #fixed error, I had passage_text instead of title
            raise HTTPException(status_code=400, detail="Title is too long (40 characters max)")
        
        #Current 40 max character title validation
        if len(passage_text) > PASSG_MAX_CHARS:
            raise HTTPException(status_code=400, detail="Passage text is too long (500 characters max)")

        #Validation file type of accepted files
        filename = self.__audio_file.filename or "audio"
        ext = os.path.splitext(filename.lower())[1]
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail="Invalid audio format (WAV, MP3, M4A, AAC)")

        #Current audio file size limit
        data = await self.__audio_file.read()
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=400, detail="Audio file too large (max 10MB)")

        #Save audio to temp file for processing
        tmp_dir = os.path.join("backend", "uploads", "tmp")
        os.makedirs(tmp_dir, exist_ok=True)

        tmp_name = f"{uuid.uuid4().hex}{ext}"
        tmp_abs_path = os.path.join(tmp_dir, tmp_name)
        
        with open(tmp_abs_path, "wb") as f:
            f.write(data)

        conn = get_conn()
        processed_abs_path = None  
        processed_audio_url = None  
        passage_id = None  
        audio_id = None       

        try:
            with conn.cursor() as cursor:
                #Fetch the language code that was selected from the session setup
                cursor.execute(
                    """
                    SELECT language_code
                    FROM sessions
                    WHERE id = %s AND user_id = %s
                    """,
                    (self.__session_id, user_id),
                )
                row = cursor.fetchone()
                if row is None:
                    raise HTTPException(status_code=404, detail="Session not found")

                language_code = (row[0] or "").strip().upper()
                if not language_code:
                    raise HTTPException(status_code=400, detail="Session language is missing")

                if _custom_passage_title_exists(conn, user_id, title):
                    raise HTTPException(
                        status_code=409,
                        detail="A custom passage with that title already exists. Please choose a different title.",
                    )

                #preprocess the temp audio and save it as the reference audio
                uploads_dir = os.path.join("backend", "uploads", "reference_audio")
                os.makedirs(uploads_dir, exist_ok=True)

                out_base = uuid.uuid4().hex 
                pre = AudioPreprocessService() 
                processed_abs_path, vad = pre.preprocess_reference_audio( 
                    input_path=tmp_abs_path,
                    output_dir=uploads_dir,
                    output_basename=out_base,
                )

                processed_filename = os.path.basename(processed_abs_path)
                processed_audio_url = f"/uploads/reference_audio/{processed_filename}"
                    
            #now the db stores the processed reference audio
            with conn.cursor() as cursor:
                #difficulty = "challenging" if len(passage_text) >= 100 else "easy" taking away default difficulty 
                cursor.execute(
                    """
                    INSERT INTO reference_passages
                    (title, passage_text, language, owner_user_id, source)
                    VALUES (%s, %s, %s, %s, 'user')
                    RETURNING id;
                    """,
                    (title, passage_text, language_code, user_id),
                )
                passage_id = cursor.fetchone()[0]

                #Insert audio
                cursor.execute(
                    """
                    INSERT INTO reference_audio
                    (reference_passage_id, audio_url)
                    VALUES (%s, %s)
                    RETURNING id;
                    """,
                    (passage_id, processed_audio_url),
                )
                audio_id = cursor.fetchone()[0]

                #added azure pronounciation assessment on reference audio 3/26 sarah
                print("RUNNING AZURE IN NORMAL UPLOAD FLOW")
                azure_payload = await run_azure_on_reference(
                    audio_path=processed_abs_path,
                    reference_text=passage_text,
                    lang=language_code,
                )
                print("AZURE NORMAL FLOW FINISHED")

                if azure_payload is None:
                    raise Exception("Azure could not recognize the reference audio — check audio quality and language setting")

                #stores the full Azure result in the reference_azure table
                _save_reference_azure_result(
                    conn,
                    reference_passage_id=passage_id,
                    reference_audio_id=audio_id,
                    azure_payload=azure_payload,
                )

            if RUN_MFA_ON_UPLOAD:
                mfa = MFAService(language_code=language_code)
                alignment_json = mfa.run_alignment( 
                    audio_wav_path=processed_abs_path,
                    transcript_text=passage_text,
                )

                #for phoneme_sequence field in db based off of MFA output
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
                    
                with conn.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO reference_alignment
                        (reference_passage_id, phoneme_sequence, alignment_timestamps, model_used)
                        VALUES (%s, %s, %s::jsonb, %s)
                        RETURNING id;
                        """,
                        (
                            passage_id,
                            phoneme_sequence,
                            json_dumps(alignment_json),
                            f"MFA-{language_code}",
                        )
                    )
                    reference_alignment_id = cursor.fetchone()[0]

            if RUN_MFA_ON_UPLOAD and RUN_GOP_ON_UPLOAD:
                gop = GOPService(language_code=language_code)
                gop_result = gop.extract_gop_features(
                    audio_wav_path=processed_abs_path,
                    alignment_json=alignment_json,
                )

                with conn.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO reference_gop
                        (reference_passage_id, reference_alignment_id, gop_scores_jsonb, feature_matrix_jsonb, kaldi_model_used)
                        VALUES (%s, %s, %s::jsonb, %s::jsonb, %s)
                        ON CONFLICT (reference_passage_id)
                        DO UPDATE SET
                            reference_alignment_id = EXCLUDED.reference_alignment_id,
                            gop_scores_jsonb = EXCLUDED.gop_scores_jsonb,
                            feature_matrix_jsonb = EXCLUDED.feature_matrix_jsonb,
                            kaldi_model_used = EXCLUDED.kaldi_model_used,
                            created_at = CURRENT_TIMESTAMP;
                        """,
                        (
                            passage_id,
                            reference_alignment_id,
                            json_dumps(gop_result["gop_scores"]),
                            json_dumps(gop_result["feature_matrix"]),
                            gop_result["kaldi_model_used"],
                        )
                    )

            conn.commit()


            return UploadCustomPassageResponse(
                reference_passage_id=passage_id,
                reference_audio_id=audio_id, 
                audio_url=processed_audio_url,
            )

        except HTTPException:
            conn.rollback()
            #file clean up
            self._cleanup_files(tmp_abs_path, processed_abs_path)
            raise

        except Exception as e:
            print("Upload Custom Passage Error:", repr(e))
            conn.rollback()
            self._cleanup_files(tmp_abs_path, processed_abs_path)
            raise HTTPException(status_code=400, detail="Failed to upload custom passage")
        
        finally:
            release_conn(conn)
            #remove tmp upload
            try:
                if os.path.exists(tmp_abs_path):
                    os.remove(tmp_abs_path)
            except Exception:
                pass

    #clean up files if db fails after saving the audio
    def _cleanup_files(self, tmp_path: str, processed_path: str | None):
        try:
            if processed_path and os.path.exists(processed_path):
                os.remove(processed_path)
        except Exception:
            pass
        try:
            if tmp_path and os.path.exists(tmp_path):
                os.remove(tmp_path)
        except Exception:
            pass

# Added by Angelo: shared helper to decode current user from bearer token
def _get_user_id_from_token(token: str) -> int:
    try:
        payload = jwt.decode(
            token,
            os.environ["SECRET_KEY"],
            algorithms=[os.environ["ALGORITHM"]],
        )
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
        return int(user_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")


# Added by Angelo: create upload job row in DB
def _create_upload_job(user_id: int, session_id: int) -> str:
    conn = get_conn()
    job_id = uuid.uuid4().hex
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO upload_jobs
                (id, user_id, session_id, status, stage, progress_percent, message)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    job_id,
                    user_id,
                    session_id,
                    "processing",
                    "queued",
                    5,
                    "Upload received.",
                ),
            )
        conn.commit()
        return job_id
    finally:
        release_conn(conn)


# Added by Angelo: update current stage/progress of upload job
def _update_upload_job(
    job_id: str,
    *,
    status: str | None = None,
    stage: str | None = None,
    progress_percent: int | None = None,
    message: str | None = None,
    error_message: str | None = None,
    reference_passage_id: int | None = None,
) -> None:
    conn = get_conn()
    try:
        fields = []
        values = []

        if status is not None:
            fields.append("status = %s")
            values.append(status)
        if stage is not None:
            fields.append("stage = %s")
            values.append(stage)
        if progress_percent is not None:
            fields.append("progress_percent = %s")
            values.append(progress_percent)
        if message is not None:
            fields.append("message = %s")
            values.append(message)
        if error_message is not None:
            fields.append("error_message = %s")
            values.append(error_message)
        if reference_passage_id is not None:
            fields.append("reference_passage_id = %s")
            values.append(reference_passage_id)

        fields.append("updated_at = CURRENT_TIMESTAMP")

        values.append(job_id)

        with conn.cursor() as cursor:
            cursor.execute(
                f"""
                UPDATE upload_jobs
                SET {", ".join(fields)}
                WHERE id = %s
                """,
                tuple(values),
            )
        conn.commit()
    finally:
        release_conn(conn)


# Added by Angelo: read upload job for current user
def _get_upload_job_for_user(job_id: str, user_id: int):
    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT id, status, stage, progress_percent, message, error_message, reference_passage_id
                FROM upload_jobs
                WHERE id = %s AND user_id = %s
                """,
                (job_id, user_id),
            )
            return cursor.fetchone()
    finally:
        release_conn(conn)


class UploadCustomPassageJobService:
    # Added by Angelo: async job-based upload flow so frontend can poll real backend stage
    def __init__(
        self,
        token: str,
        session_id: int | None = None,
        title: str | None = None,
        passage_text: str | None = None,
        audio_file: UploadFile | None = None,
    ):
        self.__token = token
        self.__session_id = session_id
        self.__title = title
        self.__passage_text = passage_text
        self.__audio_file = audio_file

    async def start_job(self, background_tasks: BackgroundTasks):
        user_id = _get_user_id_from_token(self.__token)

        title = (self.__title or "").strip()
        passage_text = (self.__passage_text or "").strip()

        if not title:
            raise HTTPException(status_code=400, detail="Title required")

        if not passage_text:
            raise HTTPException(status_code=400, detail="Passage text required")

        if len(title) > TITLE_MAX_CHARS:
            raise HTTPException(status_code=400, detail="Title is too long (40 characters max)")

        if len(passage_text) > PASSG_MAX_CHARS:
            raise HTTPException(status_code=400, detail="Passage text is too long (500 characters max)")

        if not self.__audio_file:
            raise HTTPException(status_code=400, detail="Audio file is required")

        filename = self.__audio_file.filename or "audio"
        ext = os.path.splitext(filename.lower())[1]
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail="Invalid audio format (WAV, MP3, M4A, AAC)")

        data = await self.__audio_file.read()
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=400, detail="Audio file too large (max 10MB)")

        # Added by Angelo: validate session now so we fail fast before making a job
        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT language_code
                    FROM sessions
                    WHERE id = %s AND user_id = %s
                    """,
                    (self.__session_id, user_id),
                )
                row = cursor.fetchone()
                if row is None:
                    raise HTTPException(status_code=404, detail="Session not found")

                language_code = (row[0] or "").strip().upper()
                if not language_code:
                    raise HTTPException(status_code=400, detail="Session language is missing")

                if _custom_passage_title_exists(conn, user_id, title):
                    raise HTTPException(
                        status_code=409,
                        detail="A custom passage with that title already exists. Please choose a different title.",
                    )
        finally:
            release_conn(conn)

        # Added by Angelo: save upload to temp path before background processing starts
        tmp_dir = os.path.join("backend", "uploads", "tmp")
        os.makedirs(tmp_dir, exist_ok=True)

        tmp_name = f"{uuid.uuid4().hex}{ext}"
        tmp_abs_path = os.path.join(tmp_dir, tmp_name)

        with open(tmp_abs_path, "wb") as f:
            f.write(data)

        job_id = _create_upload_job(user_id, self.__session_id)

        background_tasks.add_task(
            self._process_job,
            job_id,
            user_id,
            self.__session_id,
            title,
            passage_text,
            language_code,
            tmp_abs_path,
        )

        return UploadJobCreateResponse(
            job_id=job_id,
            status="processing",
            stage="queued",
            progress_percent=5,
            message="Upload received.",
        )

    def get_status(self, job_id: str):
        user_id = _get_user_id_from_token(self.__token)
        row = _get_upload_job_for_user(job_id, user_id)

        if not row:
            raise HTTPException(status_code=404, detail="Upload job not found")

        return UploadJobStatusResponse(
            job_id=row[0],
            status=row[1],
            stage=row[2],
            progress_percent=row[3],
            message=row[4] or "",
            error_message=row[5],
            reference_passage_id=row[6],
        )

    def _process_job(
        self,
        job_id: str,
        user_id: int,
        session_id: int,
        title: str,
        passage_text: str,
        language_code: str,
        tmp_abs_path: str,
    ):
        conn = get_conn()
        processed_abs_path = None
        processed_audio_url = None
        passage_id = None
        audio_id = None

        try:
            _update_upload_job(
                job_id,
                status="processing",
                stage="preprocessing_audio",
                progress_percent=25,
                message="Preprocessing reference audio...",
            )

            uploads_dir = os.path.join("backend", "uploads", "reference_audio")
            os.makedirs(uploads_dir, exist_ok=True)

            out_base = uuid.uuid4().hex
            pre = AudioPreprocessService()
            processed_abs_path, vad = pre.preprocess_reference_audio(
                input_path=tmp_abs_path,
                output_dir=uploads_dir,
                output_basename=out_base,
            )

            processed_filename = os.path.basename(processed_abs_path)
            processed_audio_url = f"/uploads/reference_audio/{processed_filename}"

            _update_upload_job(
                job_id,
                status="processing",
                stage="saving_reference_data",
                progress_percent=45,
                message="Saving passage data...",
            )

            with conn.cursor() as cursor:
                #difficulty = "challenging" if len(passage_text) >= 100 else "easy"
                cursor.execute(
                    """
                    INSERT INTO reference_passages
                    (title, passage_text, language, owner_user_id, source)
                    VALUES (%s, %s, %s, %s, 'user')
                    RETURNING id;
                    """,
                    (title, passage_text, language_code, user_id),
                )
                passage_id = cursor.fetchone()[0]

                cursor.execute(
                    """
                    INSERT INTO reference_audio
                    (reference_passage_id, audio_url)
                    VALUES (%s, %s)
                    RETURNING id;
                    """,
                    (passage_id, processed_audio_url),
                )
                audio_id = cursor.fetchone()[0]

            _update_upload_job(
                job_id,
                status="processing",
                stage="running_azure",
                progress_percent=75,
                message="Analyzing reference audio...",
            )

            print("RUNNING AZURE IN JOB FLOW")

            #run azure on reference audio in the background job flow
            azure_payload = asyncio.run(
                run_azure_on_reference(
                    audio_path=processed_abs_path,
                    reference_text=passage_text,
                    lang=language_code,
                )
            )
            print("AZURE JOB FLOW FINISHED")

            if azure_payload is None:
                raise Exception("Azure could not recognize the reference audio — check audio quality and language setting")

            _update_upload_job(
                job_id,
                status="processing",
                stage="saving_azure_results",
                progress_percent=90,
                message="Saving pronunciation analysis...",
            )
            #save azure result after processing in job flow
            _save_reference_azure_result(
                conn,
                reference_passage_id=passage_id,
                reference_audio_id=audio_id,
                azure_payload=azure_payload,
            )

            reference_alignment_id = None
            alignment_json = None

            if RUN_MFA_ON_UPLOAD:
                _update_upload_job(
                    job_id,
                    status="processing",
                    stage="running_mfa",
                    progress_percent=65,
                    message="Running alignment...",
                )

                mfa = MFAService(language_code=language_code)
                alignment_json = mfa.run_alignment(
                    audio_wav_path=processed_abs_path,
                    transcript_text=passage_text,
                )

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

                    if not phoneme_sequence:
                        raise HTTPException(status_code=400, detail="MFA output missing phones")

                with conn.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO reference_alignment
                        (reference_passage_id, phoneme_sequence, alignment_timestamps, model_used)
                        VALUES (%s, %s, %s::jsonb, %s)
                        RETURNING id;
                        """,
                        (
                            passage_id,
                            phoneme_sequence,
                            json_dumps(alignment_json),
                            f"MFA-{language_code}",
                        )
                    )
                    reference_alignment_id = cursor.fetchone()[0]

            if RUN_MFA_ON_UPLOAD and RUN_GOP_ON_UPLOAD and alignment_json is not None and reference_alignment_id is not None:
                _update_upload_job(
                    job_id,
                    status="processing",
                    stage="running_gop",
                    progress_percent=85,
                    message="Calculating pronunciation features...",
                )

                gop = GOPService(language_code=language_code)
                gop_result = gop.extract_gop_features(
                    audio_wav_path=processed_abs_path,
                    alignment_json=alignment_json,
                )

                with conn.cursor() as cursor:
                    cursor.execute(
                        """
                        INSERT INTO reference_gop
                        (reference_passage_id, reference_alignment_id, gop_scores_jsonb, feature_matrix_jsonb, kaldi_model_used)
                        VALUES (%s, %s, %s::jsonb, %s::jsonb, %s)
                        ON CONFLICT (reference_passage_id)
                        DO UPDATE SET
                            reference_alignment_id = EXCLUDED.reference_alignment_id,
                            gop_scores_jsonb = EXCLUDED.gop_scores_jsonb,
                            feature_matrix_jsonb = EXCLUDED.feature_matrix_jsonb,
                            kaldi_model_used = EXCLUDED.kaldi_model_used,
                            created_at = CURRENT_TIMESTAMP;
                        """,
                        (
                            passage_id,
                            reference_alignment_id,
                            json_dumps(gop_result["gop_scores"]),
                            json_dumps(gop_result["feature_matrix"]),
                            gop_result["kaldi_model_used"],
                        )
                    )

            conn.commit()

            _update_upload_job(
                job_id,
                status="completed",
                stage="completed",
                progress_percent=100,
                message="Practice is ready.",
                reference_passage_id=passage_id,
            )

        except HTTPException as e:
            conn.rollback()
            self._cleanup_files(tmp_abs_path, processed_abs_path)
            _update_upload_job(
                job_id,
                status="failed",
                stage="failed",
                progress_percent=100,
                message="Upload failed.",
                error_message=str(e.detail),
            )
        except Exception as e:
            import traceback
            print("Upload Custom Passage Job Error:", repr(e))
            traceback.print_exc()
            conn.rollback()
            self._cleanup_files(tmp_abs_path, processed_abs_path)
            _update_upload_job(
                job_id,
                status="failed",
                stage="failed",
                progress_percent=100,
                message="Upload failed.",
                error_message="Failed to upload custom passage",
            )
        finally:
            release_conn(conn)
            try:
                if os.path.exists(tmp_abs_path):
                    os.remove(tmp_abs_path)
            except Exception:
                pass
            

    # Added by Angelo: cleanup helper reused in async job flow
    def _cleanup_files(self, tmp_path: str, processed_path: str | None):
        try:
            if processed_path and os.path.exists(processed_path):
                os.remove(processed_path)
        except Exception:
            pass
        try:
            if tmp_path and os.path.exists(tmp_path):
                os.remove(tmp_path)
        except Exception:
            pass


#to help convert the alignment dictionary to json string
def json_dumps(obj) -> str:
  import json
  return json.dumps(obj, ensure_ascii=False)


#inserts azure pronounciation results into the reference_azure table
def _save_reference_azure_result(conn, reference_passage_id: int, reference_audio_id: int, azure_payload: dict):
    #added for debugging to see what was saving into the db
    print("ABOUT TO SAVE AZURE PAYLOAD:")
    print(json.dumps(azure_payload, indent=2, ensure_ascii=False))

    with conn.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO reference_azure
            (reference_passage_id, reference_audio_id, azure_result_jsonb)
            VALUES (%s, %s, %s::jsonb)
            """,
            (
                reference_passage_id,
                reference_audio_id,
                json.dumps(azure_payload, ensure_ascii=False)
            ),
        )
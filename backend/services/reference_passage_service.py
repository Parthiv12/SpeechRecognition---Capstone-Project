#file for validating and inserting user uploaded custom passage information into respective tables by sarah
from backend.db_connection.db import *
from backend.models.models import *
from fastapi import HTTPException, status, UploadFile
import os
from jose import jwt
import uuid

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".aac"}
MAX_BYTES = 10 * 1024 * 1024  
PASSG_MAX_CHARS = 500
TITLE_MAX_CHARS = 40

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
        if len(passage_text) > PASSG_MAX_CHARS:
            raise HTTPException(status_code=400, detail="Passage text is too long (500 characters max)")
        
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

        #Save audio 
        uploads_dir = os.path.join("backend", "uploads", "reference_audio")
        os.makedirs(uploads_dir, exist_ok=True)

        safe_name = f"{uuid.uuid4().hex}{ext}"
        abs_path = os.path.join(uploads_dir, safe_name)
        with open(abs_path, "wb") as f:
            f.write(data)

        audio_url = f"/uploads/reference_audio/{safe_name}"

        conn = get_conn()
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

                #Insert user uploaded custom passage info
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
                    (passage_id, audio_url),
                )
                audio_id = cursor.fetchone()[0]

            conn.commit()
            return UploadCustomPassageResponse(
                reference_passage_id=passage_id,
                reference_audio_id=audio_id,
                audio_url=audio_url,
            )

        except HTTPException:
            conn.rollback()
            #Remove saved file if something fails in the DB
            try:
                if os.path.exists(abs_path):
                    os.remove(abs_path)
            except Exception:
                pass
            raise

        except Exception as e:
            print("Upload Custom Passage Error:", repr(e))
            conn.rollback()
            try:
                if os.path.exists(abs_path):
                    os.remove(abs_path)
            except Exception:
                pass
            raise HTTPException(status_code=400, detail="Failed to upload custom passage")

        finally:
            release_conn(conn)
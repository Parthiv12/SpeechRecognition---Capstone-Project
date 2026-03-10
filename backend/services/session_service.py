#file for creating a new session made by Sarah
#gets the user_id and inserts it into sessions, then returns the created sessions table row
from backend.db_connection.db import *
from backend.models.models import *
from fastapi import HTTPException, status
import os
from jose import jwt

# Added by Angelo: safely resolve current user's id from auth dependency
def _resolve_current_user_id(current_user) -> int | None:
    if isinstance(current_user, dict):
        uid = current_user.get("id") or current_user.get("user_id") or current_user.get("sub")
        if uid:
            return int(uid)

        email = current_user.get("email")
    else:
        uid = getattr(current_user, "id", None) or getattr(current_user, "user_id", None)
        if uid:
            return int(uid)

        email = getattr(current_user, "email", None)

    if not email:
        return None

    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM users WHERE email = %s",
                (str(email).lower(),)
            )
            row = cursor.fetchone()
            return int(row[0]) if row else None
    finally:
        release_conn(conn)

class CreateSessionService:
    def __init__(self, token: str, session: CreateSession):
        self.__token = token
        self.__session = session

    def create_session(self):
        return self.__create_session()
    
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
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated",)
            return int(user_id)
        except Exception:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated",)

    def __create_session(self):
        user_id = self.__get_user_id_from_token()
        conn = get_conn()

        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO sessions (user_id, name, language_code, start_time)
                    VALUES (%s, %s, %s, now())
                    RETURNING id, user_id, name, language_code, start_time, created_at, updated_at
                    """,
                    (
                        user_id,
                        self.__session.name.strip(),
                        self.__session.language_code.strip().upper(),
                    ),
                )
                row = cursor.fetchone()
                conn.commit()

                return CreateSessionResponse(
                    id=row[0],
                    user_id=row[1],
                    name=row[2],
                    language_code=row[3],
                    start_time=row[4],
                    created_at=row[5],
                    updated_at=row[6],
                )

        except Exception as e:
            print("Create Session Error:", repr(e))
            conn.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to create session",
            )
        finally:
            release_conn(conn)

class SessionHistoryService:
    # Added by Angelo: build dashboard/session details data from DB
    def __init__(self, current_user):
        self.__current_user = current_user

    def get_history(self):
        conn = get_conn()
        try:
            user_id = _resolve_current_user_id(self.__current_user)
            if not user_id:
                return []

            with conn.cursor() as cursor:
                cursor.execute("""
                    SELECT
                        s.id,
                        s.name,
                        s.language_code,
                        s.start_time,
                        s.end_time,
                        COALESCE(s.score, ROUND(AVG(a.score))::int, 0) AS avg_score_percent,
                        COUNT(a.id)::int AS passages_count
                    FROM sessions s
                    LEFT JOIN attempts a ON a.session_id = s.id
                    WHERE s.user_id = %s
                    GROUP BY s.id, s.name, s.language_code, s.start_time, s.end_time, s.score
                    ORDER BY s.start_time DESC;
                """, (user_id,))
                sessions_rows = cursor.fetchall()

                sessions = []

                for row in sessions_rows:
                    session_id, session_name, language_code, start_time, end_time, avg_score, passages_count = row

                    duration_min = 0
                    if start_time and end_time:
                        duration_min = max(0, int((end_time - start_time).total_seconds() // 60))

                    cursor.execute("""
                        SELECT
                            a.id,
                            COALESCE(rp.title, 'Untitled Passage') AS title,
                            rp.language,
                            COALESCE(a.score, 0) AS score_percent,
                            a.user_audio_url
                        FROM attempts a
                        JOIN reference_passages rp ON rp.id = a.reference_passage_id
                        WHERE a.session_id = %s
                        ORDER BY a.created_at ASC;
                    """, (session_id,))
                    attempt_rows = cursor.fetchall()

                    passages = []
                    for a_id, title, language, score_percent, user_audio_url in attempt_rows:
                        passages.append({
                            "id": a_id,
                            "title": title,
                            "languageTag": language or language_code,
                            "scorePercent": score_percent or 0,
                            "accuracyPercent": score_percent or 0,
                            "wordsMatched": 0,
                            "wordsTotal": 0,
                            "mispronounced": 0,
                            "skipped": 0,
                            "added": 0,
                            "timing": 0,
                            "tokens": [],
                            "userAudioUrl": user_audio_url,
                        })

                    # Added by Angelo: Windows-safe date label formatting
                    if start_time:
                        date_label = f"{start_time.strftime('%B')} {start_time.day}, {start_time.year}"
                    else:
                        date_label = "Unknown Date"

                    sessions.append({
                        "id": session_id,
                        "name": session_name,
                        "dateLabel": date_label,
                        "durationMin": duration_min,
                        "passagesCount": passages_count,
                        "avgScorePercent": avg_score or 0,
                        "languageTags": [language_code] if language_code else [],
                        "passages": passages,
                    })

                return sessions
        finally:
            release_conn(conn)


class SessionRenameService:
    # Added by Angelo: rename a session from dashboard/details
    def __init__(self, current_user, session_id: int, payload):
        self.__current_user = current_user
        self.__session_id = session_id
        self.__payload = payload

    def rename(self):
        new_name = (self.__payload.name or "").strip()
        if not new_name:
            return "Session name is required"

        conn = get_conn()
        try:
            user_id = _resolve_current_user_id(self.__current_user)
            if not user_id:
                return "User not found"

            with conn.cursor() as cursor:
                cursor.execute("""
                    UPDATE sessions
                    SET name = %s, updated_at = NOW()
                    WHERE id = %s AND user_id = %s
                """, (new_name, self.__session_id, user_id))

                if cursor.rowcount != 1:
                    conn.rollback()
                    return "Session not found"

            conn.commit()
            return 1
        finally:
            release_conn(conn)


class SessionDeleteService:
    # Added by Angelo: delete a session and let FK cascades remove child rows
    def __init__(self, current_user, session_id: int):
        self.__current_user = current_user
        self.__session_id = session_id

    def delete(self):
        conn = get_conn()
        try:
            user_id = _resolve_current_user_id(self.__current_user)
            if not user_id:
                return "User not found"

            with conn.cursor() as cursor:
                cursor.execute("""
                    DELETE FROM sessions
                    WHERE id = %s AND user_id = %s
                """, (self.__session_id, user_id))

                if cursor.rowcount != 1:
                    conn.rollback()
                    return "Session not found"

            conn.commit()
            return 1
        finally:
            release_conn(conn)
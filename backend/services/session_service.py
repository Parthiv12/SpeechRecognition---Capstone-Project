# This file handles session management in the SpeechMatch backend.
# It includes creating sessions, retrieving session history/details,
# renaming/deleting sessions, and updating session duration.
#
# Sarah implemented session creation and duration tracking.
# Angelo implemented session history, rename, delete, details, and helpers.

from backend.db_connection.db import *
from backend.models.models import *
from fastapi import HTTPException, status
import os
from jose import jwt


# Added by Angelo: resolves the current user's ID from token or email for authenticated database access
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

    # Fall back to email lookup because different auth paths populate
    # current_user differently, but all of them should still resolve to one
    # concrete user id before any session query runs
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


# Added by Angelo: validates and normalizes word status values to ensure only supported labels are returned
def _safe_word_status(status_value):
    allowed = {"correct", "mispronounced", "skipped", "timing", "added"}
    status_str = str(status_value or "").strip().lower()
    return status_str if status_str in allowed else "correct"


# Added by Angelo: formats a session start time into a readable date string for display
def _build_date_label(start_time):
    if start_time:
        return f"{start_time.strftime('%B')} {start_time.day}, {start_time.year}"
    return "Unknown Date"
# Angelo: constructs a structured passage response including scoring data, tokens, and audio URLs
def _build_passage_payload(
    cursor,
    attempt_id,
    title,
    language_tag,
    score_percent,
    accuracy_percent,
    words_total,
    correct_words,
    mispronounced_words,
    skipped_words,
    added_words,
    timing_words,
    final_scoring_id,
    reference_audio_url,
):
    tokens = []
    import json
    if final_scoring_id:
        cursor.execute(
            """
            SELECT word_status
            FROM final_scoring_words_2
            WHERE final_scoring_azure_id = %s
            """,
            (final_scoring_id,),
        )
        row = cursor.fetchone()

        if row and row[0]:
            try:
                word_status_list = row[0]
                if isinstance(word_status_list, str):
                    word_status_list = json.loads(word_status_list)

                tokens = [
                    {
                        "word": str(w.get("word", "")),
                        "status": _safe_word_status(w.get("status")),
                    }
                    for w in word_status_list
                ]

            except Exception as e:
                print(f"[DEBUG] Failed to parse word_status for {final_scoring_id}: {e}")
                
    user_audio_url = None
    try:
        cursor.execute(
            "SELECT user_audio_url FROM attempts WHERE id = %s",
            (attempt_id,)
        )
        row = cursor.fetchone()
        audio_val = row[0] if row else None
        if audio_val:
            if not audio_val.startswith("/user_audio_upload/") and not audio_val.startswith("http"):
                user_audio_url = f"/user_audio_upload/{audio_val}"
            else:
                user_audio_url = audio_val
    except Exception as e:
        print(f"[DEBUG] Could not fetch user audio for attempt {attempt_id}: {e}")

    # Always return the same passage shape even when scoring rows or audio files
    # are missing so the session screens can render partial history safely
    return {
        "id": int(attempt_id),
        "title": title or "Untitled Passage",
        "languageTag": language_tag or "EN",
        "scorePercent": int(round(score_percent or 0)),
        "accuracyPercent": int(round(accuracy_percent or 0)),
        "wordsMatched": int(correct_words or 0),
        "wordsTotal": int(words_total or 0),
        "mispronounced": int(mispronounced_words or 0),
        "skipped": int(skipped_words or 0),
        "added": int(added_words or 0),
        "timing": int(timing_words or 0),
        "tokens": tokens,
        "userAudioUrl": user_audio_url,
        "referenceAudioUrl": reference_audio_url,
    }


# Added by Angelo: retrieves all attempts for a session and builds their corresponding passage payloads
def _load_session_passages(cursor, session_id, fallback_language_code):
    cursor.execute(
        """
        SELECT
            a.id,
            COALESCE(rp.title, 'Untitled Passage') AS title,
            COALESCE(rp.language, %s) AS language_tag,
            COALESCE(a.score, 0) AS score_percent,
            fs.id AS final_scoring_azure_id,
            COALESCE(fs.overall_accuracy, a.score, 0) AS accuracy_percent,
            COALESCE(fs.total_words, 0) AS words_total,
            COALESCE(fs.correct_words, 0) AS correct_words,
            COALESCE(fs.mispronounced_words, 0) AS mispronounced_words,
            COALESCE(fs.skipped_words, 0) AS skipped_words,
            COALESCE(fs.added_words, 0) AS added_words,
            COALESCE(fs.timing_words, 0) AS timing_words,
            ra.audio_url AS reference_audio_url
        FROM attempts a
        LEFT JOIN reference_passages rp
            ON rp.id = a.reference_passage_id
        LEFT JOIN reference_audio ra
            ON ra.reference_passage_id = rp.id
        LEFT JOIN final_scoring_azure fs
            ON fs.attempt_id = a.id
        WHERE a.session_id = %s
        ORDER BY a.created_at ASC
        """,
        (fallback_language_code, session_id),
    )
    attempt_rows = cursor.fetchall()

    passages = []
    for row in attempt_rows:
        (
            attempt_id,
            title,
            language_tag,
            score_percent,
            final_scoring_id,
            accuracy_percent,
            words_total,
            correct_words,
            mispronounced_words,
            skipped_words,
            added_words,
            timing_words,
            reference_audio_url,
        ) = row

        passages.append(
            _build_passage_payload(
                cursor=cursor,
                attempt_id=attempt_id,
                title=title,
                language_tag=language_tag or fallback_language_code,
                score_percent=score_percent,
                accuracy_percent=accuracy_percent,
                words_total=words_total,
                correct_words=correct_words,
                mispronounced_words=mispronounced_words,
                skipped_words=skipped_words,
                added_words=added_words,
                timing_words=timing_words,
                final_scoring_id=final_scoring_id,
                reference_audio_url=reference_audio_url,
            )
        )

    return passages

# Added by Angelo: constructs the full session response including data, duration, and associated passages
def _build_session_payload(cursor, row):
    session_id, session_name, language_code, start_time, end_time, duration_ms, avg_score, passages_count = row
    duration_min = (float(duration_ms or 0) / 1000.0) / 60.0 #added -sarah
    passages = _load_session_passages(cursor, session_id, language_code or "EN")

    # Include both the session summary and passage list so the
    # dashboard and session-details screens can share one payload
    return {
        "id": int(session_id),
        "name": session_name,
        "dateLabel": _build_date_label(start_time),
        "durationMin": round(float(duration_min), 4),
        "passagesCount": int(passages_count or len(passages)),
        "avgScorePercent": int(round(avg_score or 0)),
        "languageTags": [language_code] if language_code else [],
        "passages": passages,
    }

# Added by Sarah: handles creation of a new session for an authenticated user
# including token validation and inserting session information into the database
class CreateSessionService:
    def __init__(self, token: str, session: CreateSession):
        self.__token = token
        self.__session = session

    def create_session(self):
        return self.__create_session()

    # For rejecting request if token is invalid or missing
    def __get_user_id_from_token(self) -> int:
        try:
            payload = jwt.decode(
                self.__token,
                os.environ["SECRET_KEY"],
                algorithms=[os.environ["ALGORITHM"]],
            )
            user_id = payload.get("sub")
            if user_id is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Not authenticated",
                )
            return int(user_id)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Not authenticated",
            )

    def __create_session(self):
        user_id = self.__get_user_id_from_token()
        conn = get_conn()

        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO sessions (user_id, name, language_code, start_time)
                    VALUES (%s, %s, %s, now())
                    RETURNING id, user_id, name, language_code, start_time, created_at, updated_at, duration_ms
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
                    duration_ms=row[7], 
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
    # Added by Angelo: retrieves all sessions for a user and returns formatted session history data for the dashboard
    def __init__(self, current_user):
        self.__current_user = current_user

    def get_history(self):
        conn = get_conn()
        try:
            user_id = _resolve_current_user_id(self.__current_user)
            if not user_id:
                return []

            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT
                        s.id,
                        s.name,
                        s.language_code,
                        s.start_time,
                        s.end_time,
                        s.duration_ms, 
                        COALESCE(NULLIF(s.score, 0), ROUND(AVG(a.score))::int, 0) AS avg_score_percent,
                        COUNT(a.id)::int AS passages_count
                    FROM sessions s
                    LEFT JOIN attempts a ON a.session_id = s.id
                    WHERE s.user_id = %s
                    GROUP BY s.id, s.name, s.language_code, s.start_time, s.end_time, s.duration_ms, s.score
                    ORDER BY s.start_time DESC
                    """,
                    (user_id,),
                )
                session_rows = cursor.fetchall()

                sessions = []
                for row in session_rows:
                    # Rebuild passage summaries here so history cards can show all data from one call
                    sessions.append(_build_session_payload(cursor, row))

                return sessions
        finally:
            release_conn(conn)


class SessionDetailsService:
    # Added by Angelo: retrieves detailed information for a specific session, including all associated attempts
    def __init__(self, current_user, session_id: int):
        self.__current_user = current_user
        self.__session_id = session_id

    def get_details(self):
        conn = get_conn()
        try:
            user_id = _resolve_current_user_id(self.__current_user)
            if not user_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="User not found",
                )

            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT
                        s.id,
                        s.name,
                        s.language_code,
                        s.start_time,
                        s.end_time,
                        COALESCE(NULLIF(s.score, 0), ROUND(AVG(a.score))::int, 0) AS avg_score_percent,
                        COUNT(a.id)::int AS passages_count
                    FROM sessions s
                    LEFT JOIN attempts a ON a.session_id = s.id
                    WHERE s.id = %s AND s.user_id = %s
                    GROUP BY s.id, s.name, s.language_code, s.start_time, s.end_time, s.score
                    """,
                    (self.__session_id, user_id),
                )
                row = cursor.fetchone()

                if not row:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Session not found",
                    )

                return _build_session_payload(cursor, row)
        finally:
            release_conn(conn)


class SessionRenameService:
    # Added by Angelo: updates the name of a session for the authenticated user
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
                cursor.execute(
                    """
                    UPDATE sessions
                    SET name = %s, updated_at = NOW()
                    WHERE id = %s AND user_id = %s
                    """,
                    (new_name, self.__session_id, user_id),
                )

                if cursor.rowcount != 1:
                    conn.rollback()
                    return "Session not found"

            conn.commit()
            return 1
        finally:
            release_conn(conn)


class SessionDeleteService:
    # Added by Angelo: deletes a session and its associated data for the authenticated user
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
                cursor.execute(
                    """
                    DELETE FROM sessions
                    WHERE id = %s AND user_id = %s
                    """,
                    (self.__session_id, user_id),
                )

                if cursor.rowcount != 1:
                    conn.rollback()
                    return "Session not found"

            conn.commit()
            return 1
        finally:
            release_conn(conn)
            
# Added by Sarah: updates session duration by incrementally adding time spent on the recording screen
# it allows the session duration to update each time the user re-enters recording screen
# of the respective session
class SessionDurationService:
    def __init__(self, current_user, session_id: int, payload):
        self.__current_user = current_user
        self.__session_id = session_id
        self.__payload = payload

    def update_duration(self):
        delta_ms = int(self.__payload.delta_ms or 0)

        if delta_ms <= 0:
            return "delta_ms must be greater than 0"

        conn = get_conn()
        try:
            user_id = _resolve_current_user_id(self.__current_user)
            if not user_id:
                return "User not found"

            with conn.cursor() as cursor:
                # Add elapsed time incrementally instead of replacing duration so
                # repeated visits to the recording screen sum correctly
                cursor.execute(
                    """
                    UPDATE sessions
                    SET duration_ms = duration_ms + %s,
                        updated_at = NOW()
                    WHERE id = %s AND user_id = %s
                    """,
                    (delta_ms, self.__session_id, user_id),
                )

                if cursor.rowcount != 1:
                    conn.rollback()
                    return "Session not found"

            conn.commit()
            return 1
        finally:
            release_conn(conn)

# file for creating a new session made by Sarah
# gets the user_id and inserts it into sessions, then returns the created sessions table row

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


# Added by Angelo: normalize backend token status to only the values the frontend expects
def _safe_word_status(status_value):
    allowed = {"correct", "mispronounced", "skipped", "timing", "added"}
    status_str = str(status_value or "").strip().lower()
    return status_str if status_str in allowed else "correct"


# Added by Angelo: build safe date label without platform-specific strftime tricks
def _build_date_label(start_time):
    if start_time:
        return f"{start_time.strftime('%B')} {start_time.day}, {start_time.year}"
    return "Unknown Date"


# # Added by Angelo: convert one attempt row into the frontend passage shape
# def _build_passage_payload(
#     cursor,
#     attempt_id,
#     title,
#     language_tag,
#     score_percent,
#     accuracy_percent,
#     words_total,
#     correct_words,
#     mispronounced_words,
#     skipped_words,
#     added_words,
#     timing_words,
#     final_scoring_id,
#     reference_audio_url,
# ):
#     tokens = []

#     if final_scoring_id:
#         cursor.execute(
#             """
#             SELECT word_text, status
#             FROM final_scoring_words
#             WHERE final_scoring_id = %s
#             ORDER BY word_index ASC
#             """,
#             (final_scoring_id,),
#         )
#         token_rows = cursor.fetchall()

#         tokens = [
#             {
#                 "word": str(word_text or ""),
#                 "status": _safe_word_status(status_value),
#             }
#             for word_text, status_value in token_rows
#         ]

#     user_audio_url = None
#     try:
#         cursor.execute(
#             "SELECT user_audio_url FROM attempts WHERE id = %s",
#             (attempt_id,)
#         )
#         row = cursor.fetchone()
#         audio_val = row[0] if row else None
#         if audio_val:
#             if not audio_val.startswith("/user_audio_upload/") and not audio_val.startswith("http"):
#                 user_audio_url = f"/user_audio_upload/{audio_val}"
#             else:
#                 user_audio_url = audio_val
#     except Exception as e:
#         print(f"[DEBUG] Could not fetch user audio for attempt {attempt_id}: {e}")

#     return {
#         "id": int(attempt_id),
#         "title": title or "Untitled Passage",
#         "languageTag": language_tag or "EN",
#         "scorePercent": int(round(score_percent or 0)),
#         "accuracyPercent": int(round(accuracy_percent or 0)),
#         "wordsMatched": int(correct_words or 0),
#         "wordsTotal": int(words_total or 0),
#         "mispronounced": int(mispronounced_words or 0),
#         "skipped": int(skipped_words or 0),
#         "added": int(added_words or 0),
#         "timing": int(timing_words or 0),
#         "tokens": tokens,
#         "userAudioUrl": user_audio_url,
#         "referenceAudioUrl": reference_audio_url,
#     }

# Added by Angelo: convert one attempt row into the frontend passage shape
# Made small changes - Ariq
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


# Added by Angelo: load every attempt for a session with real final scoring data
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


def _compute_session_duration_minutes(cursor, session_id, start_time, end_time):
    cursor.execute(
        """
        SELECT
            SUM(span_seconds) AS total_seconds,
            COUNT(*)::int AS attempts_with_span
        FROM (
            SELECT
                fs.attempt_id,
                (
                    MAX(fsw.attempt_end)::double precision
                    - MIN(fsw.attempt_start)::double precision
                ) AS span_seconds
            FROM final_scoring fs
            INNER JOIN final_scoring_words fsw
                ON fsw.final_scoring_id = fs.id
            INNER JOIN attempts a
                ON a.id = fs.attempt_id
            WHERE a.session_id = %s
              AND fsw.attempt_start IS NOT NULL
              AND fsw.attempt_end IS NOT NULL
            GROUP BY fs.attempt_id
            HAVING MAX(fsw.attempt_end)::double precision >= MIN(fsw.attempt_start)::double precision
        ) spans
        """,
        (session_id,),
    )
    scoring_row = cursor.fetchone()
    scoring_total_seconds = float(scoring_row[0]) if scoring_row and scoring_row[0] is not None else None

    if scoring_total_seconds is not None and scoring_total_seconds > 0:
        return max(0.0, scoring_total_seconds / 60.0)

    cursor.execute(
        """
        SELECT EXTRACT(EPOCH FROM (MAX(created_at) - MIN(created_at)))
        FROM attempts
        WHERE session_id = %s
        """,
        (session_id,),
    )
    attempt_timeline_seconds = cursor.fetchone()[0]
    if attempt_timeline_seconds is not None:
        return max(0.0, float(attempt_timeline_seconds) / 60.0)

    if start_time and end_time:
        return max(0.0, (end_time - start_time).total_seconds() / 60.0)

    return 0.0


# Added by Angelo: build one full session payload in the frontend shape
def _build_session_payload(cursor, row):
    session_id, session_name, language_code, start_time, end_time, duration_ms, avg_score, passages_count = row
    #duration_min = _compute_session_duration_minutes(cursor, session_id, start_time, end_time)  no longer using compute session duration function
    duration_min = (float(duration_ms or 0) / 1000.0) / 60.0 #added -sarah
    passages = _load_session_passages(cursor, session_id, language_code or "EN")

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


class CreateSessionService:
    def __init__(self, token: str, session: CreateSession):
        self.__token = token
        self.__session = session

    def create_session(self):
        return self.__create_session()

    # for rejecting request if token is invalid or missing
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
    # Added by Angelo: build dashboard data using real final scoring details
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
                    sessions.append(_build_session_payload(cursor, row))

                return sessions
        finally:
            release_conn(conn)


class SessionDetailsService:
    # Added by Angelo: return one full session payload for SessionDetails screen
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
class SessionDurationService:
    #added by Sarah: updates session duration with the time spend on the recording screen
    #it allows the session duration to update each time the user re-enters recording screen
    #of the respective session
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
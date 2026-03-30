# file for creating a new session made by Sarah
# gets the user_id and inserts it into sessions, then returns the created sessions table row


from backend.db_connection.db import *
from backend.models.models import *
from fastapi import HTTPException, status
import os
from jose import jwt
import re

# Helper for word-level alignment and deviation scoring
def calculate_deviation(reference_text: str, spoken_text: str) -> dict:
    """
    Aligns reference and spoken text at the word level and computes deviation metrics.
    Uses a simple edit distance (Levenshtein) alignment.
    """
    def tokenize(text):
        # Lowercase, remove punctuation, split on whitespace
        return re.findall(r'\b\w+\b', text.lower())

    ref_words = tokenize(reference_text)
    spoken_words = tokenize(spoken_text)
    n, m = len(ref_words), len(spoken_words)

    # DP table for edit distance
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        dp[i][0] = i
    for j in range(m + 1):
        dp[0][j] = j

    for i in range(1, n + 1):
        for j in range(1, m + 1):
            if ref_words[i - 1] == spoken_words[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = 1 + min(
                    dp[i - 1][j],    # deletion
                    dp[i][j - 1],    # insertion
                    dp[i - 1][j - 1] # substitution
                )

    # Backtrack to get alignment
    i, j = n, m
    matched, missing, extra, substituted = 0, [], [], []
    while i > 0 or j > 0:
        if i > 0 and j > 0 and ref_words[i - 1] == spoken_words[j - 1]:
            matched += 1
            i -= 1
            j -= 1
        elif i > 0 and j > 0 and dp[i][j] == 1 + dp[i - 1][j - 1]:
            substituted.append((ref_words[i - 1], spoken_words[j - 1]))
            i -= 1
            j -= 1
        elif j > 0 and dp[i][j] == 1 + dp[i][j - 1]:
            extra.append(spoken_words[j - 1])
            j -= 1
        else:
            missing.append(ref_words[i - 1])
            i -= 1

    missing_count = len(missing)
    extra_count = len(extra)
    substitution_count = len(substituted)
    deviation_score = max(
        0.0,
        100.0 * (
            1.0 - (
                missing_count + extra_count + substitution_count
            ) / max(1, len(ref_words))
        )
    )

    return {
        "reference_word_count": len(ref_words),
        "spoken_word_count": len(spoken_words),
        "matched_words": matched,
        "missing_words": missing[::-1],
        "extra_words": extra[::-1],
        "substituted_words": substituted[::-1],
        "deviation_score": deviation_score
    }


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


# Added by Angelo: convert one attempt row into the frontend passage shape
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
):
    tokens = []
    reference_text = title or ""
    # For demonstration, let's assume spoken_text is available (replace with actual transcript)
    spoken_text = title or ""  # TODO: Replace with actual spoken transcript

    if final_scoring_id:
        cursor.execute(
            """
            SELECT word_text, status
            FROM final_scoring_words
            WHERE final_scoring_id = %s
            ORDER BY word_index ASC
            """,
            (final_scoring_id,),
        )
        token_rows = cursor.fetchall()

        tokens = [
            {
                "word": str(word_text or ""),
                "status": _safe_word_status(status_value),
            }
            for word_text, status_value in token_rows
        ]


    # --- Timing calculation (replace with real values if available) ---
    speech_duration = 0.0  # TODO: Replace with actual duration
    expected_duration = 0.5 * max(1, len(reference_text.split()))  # 0.5s per word as a simple estimate
    pace_ratio = speech_duration / expected_duration if expected_duration else 0.0
    timing_score = max(0, 100 - abs(pace_ratio - 1) * 100)  # 100 if perfect pace, less if too fast/slow
    pause_count = 0  # TODO: Replace with actual pause count if available
    timing_words = []  # TODO: Fill with per-word timing if available

    # --- Deviation calculation ---
    deviation = calculate_deviation(reference_text, spoken_text)

    # Log timing and deviation for debugging
    print("[DEBUG] Timing:", {
        "speech_duration_s": speech_duration,
        "expected_duration_s": expected_duration,
        "pace_ratio": pace_ratio,
        "timing_score": timing_score,
        "pause_count": pause_count,
        "timing_words": timing_words,
    })
    print("[DEBUG] Deviation:", deviation)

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
        "completeness": deviation["deviation_score"],
        "timing": {
            "speech_duration_s": speech_duration,
            "expected_duration_s": expected_duration,
            "pace_ratio": pace_ratio,
            "timing_score": timing_score,
            "pause_count": pause_count,
            "timing_words": timing_words,
        },
        "deviation": deviation,
        "tokens": tokens,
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
            fs.id AS final_scoring_id,
            COALESCE(fs.overall_accuracy, a.score, 0) AS accuracy_percent,
            COALESCE(fs.total_words, 0) AS words_total,
            COALESCE(fs.correct_words, 0) AS correct_words,
            COALESCE(fs.mispronounced_words, 0) AS mispronounced_words,
            COALESCE(fs.skipped_words, 0) AS skipped_words,
            COALESCE(fs.added_words, 0) AS added_words,
            COALESCE(fs.timing_words, 0) AS timing_words
        FROM attempts a
        LEFT JOIN reference_passages rp
            ON rp.id = a.reference_passage_id
        LEFT JOIN final_scoring fs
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
    session_id, session_name, language_code, start_time, end_time, avg_score, passages_count = row
    duration_min = _compute_session_duration_minutes(cursor, session_id, start_time, end_time)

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
                        COALESCE(NULLIF(s.score, 0), ROUND(AVG(a.score))::int, 0) AS avg_score_percent,
                        COUNT(a.id)::int AS passages_count
                    FROM sessions s
                    LEFT JOIN attempts a ON a.session_id = s.id
                    WHERE s.user_id = %s
                    GROUP BY s.id, s.name, s.language_code, s.start_time, s.end_time, s.score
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
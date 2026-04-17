from backend.db_connection.db import *
from psycopg2.errors import UniqueViolation
from backend.models.token import *
from backend.models.models import *
from fastapi import HTTPException, status
from backend.services.email_service import *

# File implemented by Ariq

# Inserts row into attempts table with relevant information
class AttemptService:
    def __init__(self, attempt):
        self.__attempt = attempt
    
    def insert_attempt(self):
        return self.__insert_attempt()
    
    def __insert_attempt(self):
        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """INSERT INTO attempts (session_id, reference_passage_id, score, user_audio_url, attempt_number) 
                    VALUES (%s, %s, %s, %s, 
                    (
                        SELECT COALESCE(MAX(attempt_number), 0) + 1
                        FROM attempts
                        WHERE session_id = %s
                    )) 
                    RETURNING id""",
                    (
                        self.__attempt.session_id, 
                        self.__attempt.reference_passage_id, 
                        self.__attempt.score, 
                        self.__attempt.user_audio_url,
                        self.__attempt.session_id
                    )
                )
                id = cursor.fetchone()[0]
                conn.commit()
                if not id:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                        detail="Insertion error"
                    )
                return id
        except Exception as e:
            print("Insertion Error: ", repr(e))
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=repr(e))
        finally:
            release_conn(conn)

    

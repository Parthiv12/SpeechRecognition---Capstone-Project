from backend.db_connection.db import *
from psycopg2.errors import UniqueViolation
from backend.models.token import *
from backend.models.models import *
from fastapi import HTTPException, status
from backend.services.email_service import *

#Implemented by Ariq Chowdhury

#Updates user score on a passage when a users audio has been evaluated by GOP scoring.
class AttemptService:
    def __init__(self, attempt, user_id: int):
        self.__attempt = attempt
        self.__user_id = user_id
    
    def insert_attempt(self):
        print(self.__attempt)
        return self.__insert_attempt()
    
    def __insert_attempt(self):
        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                cursor.execute(
<<<<<<< HEAD
                    """INSERT INTO attempts (user_id, session_id, reference_passage_id, score, user_audio_url, attempt_number) 
                    VALUES (%s, %s, %s, %s, %s, 
                    (
                        SELECT COALESCE(MAX(attempt_number), 0) + 1
                        FROM attempts
                        WHERE session_id = %s
                    )) 
                    RETURNING id""",
                    (
                        self.__user_id,
                        self.__attempt.session_id, 
                        self.__attempt.reference_passage_id, 
=======
                    """UPDATE attempts
                    SET score = %s,
                    WHERE id = %s
                    RETURNING id""",
                    (
                        
>>>>>>> origin/frontend-test
                        self.__attempt.score, 
                        self.__attempt.attempt_id
                    )
                )
                id = cursor.fetchone()[0]
                conn.commit()
                print("Returning attempt id: ", id)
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

    

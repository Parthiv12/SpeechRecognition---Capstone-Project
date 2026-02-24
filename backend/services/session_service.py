#file for creating a new session made by Sarah
#gets the user_id and inserts it into sessions, then returns the created sessions table row
from backend.db_connection.db import *
from backend.models.models import *
from fastapi import HTTPException, status
import os
from jose import jwt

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
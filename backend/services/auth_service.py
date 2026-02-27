from backend.db_connection.db import *
from psycopg2.errors import UniqueViolation
import bcrypt
from backend.models.token import *
from backend.models.models import *
from fastapi import HTTPException, status
from backend.services.email_service import *


#Implemented by Ariq Chowdhury

#Business Logic for user registration
class UserRegistrationService:
    def __init__(self, user):
        self.__user = user

    def register(self):
        return self.__register()

    #Hashes users password
    def __hash_pass(self):
        salt = bcrypt.gensalt()
        password = self.__user.password.strip().encode("utf-8")
        #Line 25 has been implemented by Sarah Sashini
        # hashed = bcrypt.hashpw(password, salt)
        hashed = bcrypt.hashpw(password, salt).decode("utf-8")
        return hashed

    #Inserts user data into database
    def  __register(self):
        password = self.__hash_pass()
        conn = get_conn()
        
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO users (email, pass, first_name, last_name) VALUES (%s, %s, %s, %s)",
                    (
                        self.__user.email.lower(),
                        password,
                        self.__user.first_name,
                        self.__user.last_name
                    )
                )
                conn.commit()
        except UniqueViolation:
            print("error1")
            conn.rollback()
            return 2
        except Exception as e:
            print("ERROR: ", e)
            conn.rollback()
            return e
        finally:
            release_conn(conn)
        return 1

#Business logic for user login
class UserLoginService:
    def __init__(self, user):
        self.__user = user

    def login(self):
        return self.__check_pass()

    #Checks if given password matches hashed password
    def __check_pass(self):
        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    "SELECT pass, first_name, id, is_verified FROM users WHERE email = %s",
                    (self.__user.email.lower(),)
                )
                row = cursor.fetchone()
                if not row:
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="User does not exist"
                    )
                hashed_pass, first_name, user_id, verified = row
            #if bcrypt.checkpw(self.__user.password.strip().encode("utf-8"), bytes(hashed_pass)):
            #Checks if a user is verified
            if not verified:
                return {
                    "verified": False
                }
            #Line 86 implemented by Sarah Sashini
            if bcrypt.checkpw(self.__user.password.strip().encode("utf-8"), hashed_pass.encode("utf-8")):
                access_token = CreateToken.create_access_token(
                    data={"sub": str(user_id)}
                )
                refresh_token = CreateToken.create_refresh_token(
                    data={"sub": str(user_id)}
                )
                #If login success, then below is returned
                return {
                    "access_token": access_token,
                    "refresh_token": refresh_token,
                    "token_type": "bearer",
                    "verified": True
                }
        # except Exception:
        #     return None
        #Line 104 and 105 has been implemented by Sarah Sashini
        except Exception as e:
            print("Login Error: ", repr(e))
            return None
        finally:
            release_conn(conn)
        return None

#Business logic to get access token from given refresh token
class RefreshService:
    def __init__(self, refresh_token):
        self.__refresh_token = refresh_token

    def refresh(self):
        return self.__refresh()

    def __refresh(self):
        payload = jwt.decode(
            self.__refresh_token,
            os.environ['REFRESH_SECRET_KEY'],
            algorithms=[os.eviron['ALGORITHM']]
        )
        user_id = payload.get("user_id")
        new_access_token = CreateToken.create_access_token(
            data={"sub": user_id}
        )
        return {
            "access_token": new_access_token,
            "token_type": "bearer"
        } 

#Business logic to get user information after a user logs in
class CurrentUserService:
    def __init__(self, token):
        self.__token = token
        

    def get_current_user(self):
        return self.__current_user()

    def __current_user(self):
        
        payload = jwt.decode(self.__token, os.environ['SECRET_KEY'], algorithms=[os.environ['ALGORITHM']])
        id: str = payload.get("sub")
        if id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User not found"
            )
        #Call from redis eventually
        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                #This is used to get the users first name and email to return to the front end after a user logs in for the settings page (by Angelo)
                cursor.execute(
                    "SELECT first_name, email FROM users WHERE id = %s", 
                    (id,)
                )
                row = cursor.fetchone()
                if not row:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="User not found"
                    )
                first_name, email = row
                return GetUser(name=first_name, email=email)
        except Exception:
            raise HTTPException( 
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Not authenticated"    
            )
        finally:
            release_conn(conn)
                

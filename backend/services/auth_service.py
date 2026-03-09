from backend.db_connection.db import *
from psycopg2.errors import UniqueViolation
import bcrypt
from backend.models.token import *
from backend.models.models import *
from fastapi import HTTPException, status
from backend.services.email_service import *
import re # Added by Angelo for password validation
from typing import Optional  # Added by Angelo for typing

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
            algorithms=[os.environ['ALGORITHM']]
        )
        # Added by Angelo: refresh tokens use "sub" in this codebase
        user_id = payload.get("sub")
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

class CurrentUserService:
    def __init__(self, token):
        self.__token = token

    def get_current_user(self):
        return self.__current_user()

    def __current_user(self):
        payload = jwt.decode(
            self.__token,
            os.environ['SECRET_KEY'],
            algorithms=[os.environ['ALGORITHM']]
        )
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User not found"
            )

        conn = get_conn()
        try:
            with conn.cursor() as cursor:
                #This is used to get the users first name and email to return to the front end after a user logs in for the settings page (by Angelo)
                cursor.execute(
                    "SELECT first_name, email FROM users WHERE id = %s",
                    (user_id,)
                )
                row = cursor.fetchone()
                if not row:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="User not found"
                    )
                first_name, email = row
                return GetUser(id=int(user_id), name=first_name, email=email)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Not authenticated"
            )
        finally:
            release_conn(conn)

def _password_policy_error(pw: str) -> Optional[str]:
    # match your frontend bullets: 8–20, upper, lower, number, special, no spaces
    if pw is None:
        return "Password is required"
    if " " in pw:
        return "Password cannot contain spaces"
    if len(pw) < 8 or len(pw) > 20:
        return "Password must be 8–20 characters"
    if not re.search(r"[A-Z]", pw):
        return "Password must include at least 1 uppercase letter"
    if not re.search(r"[a-z]", pw):
        return "Password must include at least 1 lowercase letter"
    if not re.search(r"[0-9]", pw):
        return "Password must include at least 1 number"
    if not re.search(r"[^A-Za-z0-9]", pw):
        return "Password must include at least 1 special character"
    return None


class UserPasswordChangeService:
    # added by Angelo: service for /auth/change_password (psycopg2)
    def __init__(self, current_user, payload):
        self.current_user = current_user
        self.payload = payload

    def _get_user_id_email(self):
        if isinstance(self.current_user, dict):
            uid = (
                self.current_user.get("id")
                or self.current_user.get("user_id")
                or self.current_user.get("sub")
            )
            email = self.current_user.get("email")
            return uid, email
        uid = getattr(self.current_user, "id", None) or getattr(self.current_user, "user_id", None)
        email = getattr(self.current_user, "email", None)
        return uid, email

    def change_password(self):
        # added by Angelo: normalize inputs
        cur_pw = (self.payload.current_password or "").strip()
        new_pw = (self.payload.new_password or "").strip()
        pass2 = (self.payload.pass2 or "").strip()

        # returns: 1 success, 0 wrong current password, or string error
        if new_pw != pass2:
            return "New passwords do not match"

        policy_err = _password_policy_error(new_pw)
        if policy_err:
            return policy_err

        # added by Angelo: compare stripped passwords so “same password w/ spaces” can’t slip through
        if cur_pw == new_pw:
            return "New password must be different from current password"

        conn = get_conn()
        try:
            uid, email = self._get_user_id_email()

            if not uid and not email:
                return "User not found"

            # added by Angelo: reuse one WHERE clause for both select + update
            if uid:
                where_sql = "id = %s"
                where_params = (uid,)
            else:
                where_sql = "email = %s"
                where_params = (str(email).lower(),)

            with conn.cursor() as cursor:
                # added by Angelo: quick DB check
                cursor.execute("SELECT current_database()")
                db_name = cursor.fetchone()[0]
                print("CHANGE_PASSWORD DB:", db_name, "WHERE:", where_sql, where_params)

                cursor.execute(f"SELECT pass FROM users WHERE {where_sql}", where_params)
                row = cursor.fetchone()
                if not row:
                    return "User not found"

                stored_hash = row[0]
                if not stored_hash:
                    return "User password is not set"

                ok = bcrypt.checkpw(cur_pw.encode("utf-8"), stored_hash.encode("utf-8"))
                if not ok:
                    return 0

                new_hash = bcrypt.hashpw(
                    new_pw.encode("utf-8"),
                    bcrypt.gensalt()
                ).decode("utf-8")

                cursor.execute(f"UPDATE users SET pass = %s WHERE {where_sql}", (new_hash, *where_params))

                # added by Angelo: ensure we actually updated exactly one row
                if cursor.rowcount != 1:
                    conn.rollback()
                    return f"Password update failed (rows updated: {cursor.rowcount})"

                # added by Angelo: verify the stored hash is actually the new hash before committing
                cursor.execute(f"SELECT pass FROM users WHERE {where_sql}", where_params)
                after_row = cursor.fetchone()
                after_hash = after_row[0] if after_row else None

                if after_hash != new_hash:
                    conn.rollback()
                    return "Password update did not persist (verification failed)"

                conn.commit()
                print("CHANGE_PASSWORD UPDATED HASH PREFIX:", str(after_hash)[:10])
                return 1

        except Exception as e:
            conn.rollback()
            return str(e)
        finally:
            release_conn(conn)

class UserDeleteAccountService:
    # added by Angelo: service for /auth/delete_account (psycopg2)
    def __init__(self, current_user, payload):
        self.current_user = current_user
        self.payload = payload

    def _get_user_id_email(self):
        if isinstance(self.current_user, dict):
            uid = (
                self.current_user.get("id")
                or self.current_user.get("user_id")
                or self.current_user.get("sub")
            )
            email = self.current_user.get("email")
            return uid, email
        uid = getattr(self.current_user, "id", None) or getattr(self.current_user, "user_id", None)
        email = getattr(self.current_user, "email", None)
        return uid, email

    def delete_account(self):
        pw = (self.payload.current_password or "").strip()
        if not pw:
            return "Current password is required"

        conn = get_conn()
        try:
            uid, email = self._get_user_id_email()
            if not uid and not email:
                return "User not found"

            with conn.cursor() as cursor:
                # get password hash
                if uid:
                    cursor.execute("SELECT pass FROM users WHERE id = %s", (uid,))
                else:
                    cursor.execute("SELECT id, pass FROM users WHERE email = %s", (str(email).lower(),))
                row = cursor.fetchone()
                if not row:
                    return "User not found"

                # normalize row shape
                if uid:
                    stored_hash = row[0]
                else:
                    uid = row[0]
                    stored_hash = row[1]

                ok = bcrypt.checkpw(pw.encode("utf-8"), stored_hash.encode("utf-8"))
                if not ok:
                    return 0

                # added by Angelo: delete dependent rows
                cursor.execute(
                    "DELETE FROM reference_passages WHERE owner_user_id = %s AND source = 'user'",
                    (uid,)
                )

                # delete user
                cursor.execute("DELETE FROM users WHERE id = %s", (uid,))
                if cursor.rowcount != 1:
                    conn.rollback()
                    return f"Delete failed (rows deleted: {cursor.rowcount})"

                conn.commit()
                return 1

        except Exception as e:
            conn.rollback()
            return str(e)
        finally:
            release_conn(conn)

# added by Angelo: service for forgot password flow (psycopg2 + FastMail)
class ForgotPasswordService:
    def __init__(self, email):
        self.email = email

    async def send_reset_email(self):
        service = PasswordResetEmailService(self.email.lower().strip())
        return await service.send_reset_email()


class ResetPasswordService:
    def __init__(self, token, new_password, pass2):
        self.token = token
        self.new_password = new_password
        self.pass2 = pass2

    def reset_password(self):
        if self.new_password != self.pass2:
            return "Passwords do not match"

        password_error = _password_policy_error(self.new_password)
        if password_error:
            return password_error

        conn = get_conn()
        try:
            payload = jwt.decode(
                self.token,
                os.environ["SECRET_KEY"],
                algorithms=[os.environ["ALGORITHM"]],
            )

            if payload.get("type") != "password_reset":
                return "Invalid reset token"

            email = payload.get("sub")
            if not email:
                return "Invalid reset token"

            new_hash = bcrypt.hashpw(
                self.new_password.strip().encode("utf-8"),
                bcrypt.gensalt()
            ).decode("utf-8")

            with conn.cursor() as cursor:
                cursor.execute(
                    "UPDATE users SET pass = %s WHERE email = %s",
                    (new_hash, email.lower().strip())
                )

                if cursor.rowcount != 1:
                    conn.rollback()
                    return "User not found"

            conn.commit()
            return 1

        except Exception as e:
            conn.rollback()
            print("RESET PASSWORD ERROR:", repr(e))
            return "Invalid or expired reset token"
        finally:
            release_conn(conn)
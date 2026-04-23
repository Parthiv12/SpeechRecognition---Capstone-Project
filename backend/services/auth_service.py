# This file handles authentication and account management services in the SpeechMatch backend.
#
# It provides services for:
# - Registering new users and hashing passwords
# - Logging users in and issuing tokens
# - Refreshing access tokens
# - Returning the current authenticated user
# - Changing passwords, deleting accounts, and resetting passwords
#
# It also supports the email-based password reset flow through PasswordResetEmailService.
#
# Ariq implemented UserRegistrationService, UserLoginService, RefreshService, and CurrentUserService.
# Angelo implemented the remaining account management and password reset services.

from backend.db_connection.db import *
from psycopg2.errors import UniqueViolation
import bcrypt
from backend.models.token import *
from backend.models.models import *
from fastapi import HTTPException, status
from backend.services.email_service import *
import re
from typing import Optional

class UserRegistrationService:
    def __init__(self, user):
        self.__user = user

    def register(self):
        return self.__register()

    #Hashes password
    def __hash_pass(self):
        salt = bcrypt.gensalt()
        password = self.__user.password.strip().encode("utf-8")
        hashed = bcrypt.hashpw(password, salt).decode("utf-8")
        return hashed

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
            print("Registration failed: duplicate email")
            conn.rollback()
            return 2
        except Exception as e:
            print("ERROR: ", e)
            conn.rollback()
            return e
        finally:
            release_conn(conn)
        return 1

class UserLoginService:
    def __init__(self, user):
        self.__user = user

    def login(self):
        return self.__check_pass()

    #Checks if given password matches hashed password using bcrypt library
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
            if not verified:
                return {
                    "verified": False
                }
            if bcrypt.checkpw(self.__user.password.strip().encode("utf-8"), hashed_pass.encode("utf-8")):
                access_token = CreateToken.create_access_token(
                    data={"sub": str(user_id)}
                )
                refresh_token = CreateToken.create_refresh_token(
                    data={"sub": str(user_id)}
                )
                return {
                    "access_token": access_token,
                    "refresh_token": refresh_token,
                    "token_type": "bearer",
                    "verified": True
                }

        except Exception as e:
            print("Login Error: ", repr(e))
            return None
        finally:
            release_conn(conn)
        return None

#Gets called when a users access token expires
#Returns new access token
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
        user_id = payload.get("sub")
        new_access_token = CreateToken.create_access_token(
            data={"sub": user_id}
        )
        return {
            "access_token": new_access_token,
            "token_type": "bearer"
        }

#Grabs current logged in user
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
                return GetUser(name=first_name, email=email)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Not authenticated"
            )
        finally:
            release_conn(conn)

def _password_policy_error(pw: str) -> Optional[str]:
    # Keep password validation centralized so signup, change-password, and reset
    # flows all have the same policy and return the same messages
    if pw is None:
        return "Password is required"
    if " " in pw:
        return "Password cannot contain spaces"
    if len(pw) < 8 or len(pw) > 20:
        return "Password must be 8-20 characters"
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
    def __init__(self, current_user, payload):
        self.current_user = current_user
        self.payload = payload

    def _get_user_id_email(self):
        if isinstance(self.current_user, dict):
            uid = self.current_user.get("id") or self.current_user.get("user_id")
            email = self.current_user.get("email")
            return uid, email
        uid = getattr(self.current_user, "id", None) or getattr(self.current_user, "user_id", None)
        email = getattr(self.current_user, "email", None)
        return uid, email

    def change_password(self):
        cur_pw = (self.payload.current_password or "").strip()
        new_pw = (self.payload.new_password or "").strip()
        pass2 = (self.payload.pass2 or "").strip()

        if new_pw != pass2:
            return "New passwords do not match"

        policy_err = _password_policy_error(new_pw)
        if policy_err:
            return policy_err
        if cur_pw == new_pw:
            return "New password must be different from current password"

        conn = get_conn()
        try:
            uid, email = self._get_user_id_email()

            if not uid and not email:
                return "User not found"

            if uid:
                where_sql = "id = %s"
                where_params = (uid,)
            else:
                # Fall back to email when the auth dependency did not attach an
                # id but still identified the user
                where_sql = "email = %s"
                where_params = (str(email).lower(),)

            with conn.cursor() as cursor:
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

                if cursor.rowcount != 1:
                    conn.rollback()
                    return f"Password update failed (rows updated: {cursor.rowcount})"

                conn.commit()
                return 1

        except Exception as e:
            conn.rollback()
            return str(e)
        finally:
            release_conn(conn)

class UserDeleteAccountService:
    def __init__(self, current_user, payload):
        self.current_user = current_user
        self.payload = payload

    def _get_user_id_email(self):
        if isinstance(self.current_user, dict):
            uid = self.current_user.get("id") or self.current_user.get("user_id")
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
                if uid:
                    cursor.execute("SELECT pass FROM users WHERE id = %s", (uid,))
                else:
                    cursor.execute("SELECT id, pass FROM users WHERE email = %s", (str(email).lower(),))
                row = cursor.fetchone()
                if not row:
                    return "User not found"

                if uid:
                    stored_hash = row[0]
                else:
                    uid = row[0]
                    stored_hash = row[1]

                ok = bcrypt.checkpw(pw.encode("utf-8"), stored_hash.encode("utf-8"))
                if not ok:
                    return 0

                # Remove user-owned custom passages first so account deletion
                # does not leave user-authored reference content behind
                cursor.execute(
                    "DELETE FROM reference_passages WHERE owner_user_id = %s AND source = 'user'",
                    (uid,)
                )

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

            # Verify the token type before treating the subject as a reset target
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

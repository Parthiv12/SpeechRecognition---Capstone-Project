from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
import os
from dotenv import load_dotenv
from datetime import datetime, timedelta, timezone
from jose import jwt
from backend.db_connection.db import *
from urllib.parse import quote
from textwrap import dedent

load_dotenv()

#Implemented by Ariq Chowdhury and Angelo Kodra

#Business logic for email verification
class EmailVerificationService:
    def __init__(self, email):
        self.__email = email

    #Creates token and sends link to users email
    async def email_verification(self):
        token =  self.__create_token()
        await self.__email_verification(token)
        return {"message": "sent email"}

    def __create_token(self):
        payload = {
            "sub": self.__email,
            "type": "email_verification",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=240)
        }
        
        token = jwt.encode(
            payload,
            os.environ['SECRET_KEY'],
            algorithm=os.environ['ALGORITHM']
        )
        
        return token

    async def __email_verification(self, token):
        base_url = os.getenv("PUBLIC_BACKEND_URL", "http://localhost:8000").rstrip("/")
        verify_url = f"{base_url}/email_verified?token={quote(token)}"

        icon_url = "https://i.imgur.com/0aoWEzU.png" ## Icon for email verification by Angelo

        template = dedent(f"""
            <!doctype html>
            <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body> 
                    <div style="font-family: Arial, sans-serif; text-align:center; padding: 32px;">
                    <img src="{icon_url}" alt="SpeechMatch" width="120" style="display:block;margin:0 auto 16px;" />
                    <h2 style="margin: 12px 0;">Verify your email</h2>
                    <p>Welcome to SpeechMatch!</p>
                    <p>You are recieving this email because you recently signed up for a SpeechMatch account.</p>
                    <p>Please click the button below to verify your email address.</p>
            
                    <a href="{verify_url}" 
                        style="display:inline-block;padding:12px 18px;border-radius:10px;background:#2F5BFF;color:white;text-decoration:none;font-weight:700;">
                        CONFIRM EMAIL
                    </a>
                </body>
            </html>
        """).strip()

        conf = ConnectionConfig(
            MAIL_USERNAME=os.environ['MAIL_USER'],
            MAIL_PASSWORD=os.environ['MAIL_PASS'],
            MAIL_FROM=os.environ['MAIL_USER'],
            MAIL_PORT=587,
            MAIL_SERVER="smtp.gmail.com",
            MAIL_STARTTLS=True,
            MAIL_SSL_TLS=False
        )

        message = MessageSchema(
            subject="SpeechMatch Email Verification",
            recipients=[self.__email],
            body=template,
            subtype="html"
        )

        fm = FastMail(conf)
        await fm.send_message(message)
        return "Email sent"

#Business logic for when user clicks verification link sent to their email
class EmailVerifiedService:
    def __init__(self, token):
        self.__token = token

    def check_verification(self):
        return self.__check_verification()

    def __check_verification(self):
        conn = get_conn()
        try:
            payload = jwt.decode(
                self.__token,
                os.environ['SECRET_KEY'],
                algorithms=[os.environ['ALGORITHM']] 
            )
            email = payload.get("sub")
            with conn.cursor() as cursor:
                cursor.execute(
                    "UPDATE users SET is_verified = TRUE WHERE email = %s;",
                    (email,)
                )
                if cursor.rowcount == 0:
                    conn.rollback()
                    return False
                conn.commit()
                return True
        except Exception as e:
            print(e)
            return False
        finally:
            release_conn(conn)

#Added by Angelo: sends password reset email with secure token + reset link
class PasswordResetEmailService:
    def __init__(self, email):
        self.__email = email

    #Creates token and sends link to users email
    async def send_reset_email(self):
        token = self.__create_token()
        await self.__send_email(token)
        return {"message": "sent reset email"}

    #Builds JWT token with 30 min expiration for password reset
    def __create_token(self):
        payload = {
            "sub": self.__email,
            "type": "password_reset",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30)
        }

        return jwt.encode(
            payload,
            os.environ["SECRET_KEY"],
            algorithm=os.environ["ALGORITHM"]
        )

    #Sends reset email with link + HTML template  
    async def __send_email(self, token):
        base_url = os.getenv("PUBLIC_BACKEND_URL", "http://localhost:8000").rstrip("/")
        reset_url = f"{base_url}/auth/reset_password_form?token={quote(token)}"
        
        icon_url = "https://i.imgur.com/0aoWEzU.png"

        template = dedent(f"""
        <!doctype html>
        <html>
            <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body>
            <div style="font-family: Arial, sans-serif; text-align:center; padding: 32px;">
                <img src="{icon_url}" alt="SpeechMatch" width="120" style="display:block; margin:0 auto 16px;" />
                <h2 style="margin: 12px 0;">Reset your SpeechMatch password</h2>
                <p>Click below to set a new password.</p>
                <a href="{reset_url}"
                   style="display:inline-block; padding:12px 18px; border-radius:10px; background:#2F5BFF; color:white; text-decoration:none; font-weight:700;">
                    RESET PASSWORD
                </a>
                </div>
            </body>
        </html>
        """).strip()

        conf = ConnectionConfig(
            MAIL_USERNAME=os.environ["MAIL_USER"],
            MAIL_PASSWORD=os.environ["MAIL_PASS"],
            MAIL_FROM=os.environ["MAIL_USER"],
            MAIL_PORT=587,
            MAIL_SERVER="smtp.gmail.com",
            MAIL_STARTTLS=True,
            MAIL_SSL_TLS=False
        )

        message = MessageSchema(
            subject="SpeechMatch Password Reset",
            recipients=[self.__email],
            body=template,
            subtype="html"
        )

        fm = FastMail(conf)
        await fm.send_message(message)

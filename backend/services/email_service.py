from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
import os
from dotenv import load_dotenv
from datetime import datetime, timedelta, timezone
from jose import jwt
from backend.db_connection.db import *

load_dotenv()

#Implemented by Ariq Chowdhury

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
        verify_url = f"http://localhost:8000/email_verified?token={token}"

        template = f"""
            <html>
            <body>
            <h3> Thanks for using SpeechMatch!</h3>
            <br><p>Please click the link below to verify your email.</p>
            <a href="{verify_url}"> Verify Email</a> 
        """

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

            

from backend.services.email_service import *
from backend.models.models import *
from fastapi import HTTPException, status, APIRouter
from fastapi.responses import HTMLResponse

#Entire file implemented by Ariq Chowdhury

router = APIRouter()

#Pydantic Model, ensures body for email verification is just a email field
class Email(BaseModel):
    email: str

#Route to send email for verification
@router.post("/email_verification")
async def send_mail(email: Email):
    service = EmailVerificationService(email.email)
    return await service.email_verification()

#Route activates when a user clicks the link in their emails.
@router.get("/email_verified")
def verify(token: str):
    service = EmailVerifiedService(token)
    #Conditions for link validation or expiration
    if service.check_verification():
        return HTMLResponse(
            content="""
                <html>
                    <body style="font-family: Arial;">
                        <h1>SpeechMatch</h1>
                        <h4 style="text-align: center; margin-top: 100px;">Success! Email has been verified</h4>
                    </body>
                </html>
            """
        )
    return HTMLResponse(
            content="""
                <html>
                    <body style="font-family: Arial;">
                        <h1>SpeechMatch</h1>
                        <h4 style="text-align: center; margin-top: 100px;">Verification Failed</h4>
                        <p style="text-align: center;">Link is invalid or expired</p>
                    </body>
                </html>
            """
        )

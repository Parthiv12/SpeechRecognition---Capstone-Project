from backend.services.auth_service import (
    UserRegistrationService,
    UserLoginService,
    RefreshService,
    UserPasswordChangeService,
    UserDeleteAccountService,
    ForgotPasswordService,
    ResetPasswordService,
)
from backend.services.email_service import EmailVerificationService
from backend.models.models import (
    Registration,
    RegistrationResponse,
    ChangePassword,
    DeleteAccount,
    ForgotPasswordRequest,
    ResetPasswordRequest,
)
from fastapi import HTTPException, status, APIRouter, Depends
from fastapi.responses import HTMLResponse
from fastapi import Form
from backend.security import get_current_user
from pydantic import BaseModel


#File implemented by Ariq Chowdhury and Angelo Kodra

router = APIRouter()

# Added by Angelo: local login payload model to avoid request model mixups
class LoginRequest(BaseModel):
    email: str
    password: str

#Route for registration
@router.post('/register', response_model=RegistrationResponse)
def register(user: Registration):
    # Added by Angelo: avoid logging sensitive password fields
    print("REGISTRATION EMAIL: ", getattr(user, "email", None))

    services = UserRegistrationService(user)
    register = services.register()
    #Conditions passed from business logic functions that determine if a user has successfully registered or not
    if register == 2:
        raise HTTPException (
            status_code=status.HTTP_409_CONFLICT, #changed the error to distinguish from other potential sign up errors -sarah
            detail="Email already in use"
        )
    elif register != 1:
        raise HTTPException (
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=register
        )
    return {
        "email": user.email
    }

#Route for login
#Route for login
@router.post('/login')
async def login(user: LoginRequest):
    services = UserLoginService(user)
    login = services.login()
    #Conditions passed from business logic functions that determine if a user has successfully logged in or not
    if login is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or pass is incorrect")
    #Will not let a user log in if they have not verified their email.
    if not login.get("verified"):
        service = EmailVerificationService(user.email)
        await service.email_verification()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail={"code": "EMAIL_NOT_VERIFIED"})
    return login

#Route to get access token after posting refresh token
@router.post('/refresh')
def refresh(refresh_token: str):
    services = RefreshService(refresh_token)
    refresh_service = services.refresh()
    return refresh_service

@router.get("/me")
def me(current_user=Depends(get_current_user)):
    return {"email": getattr(current_user, "email", None) if not isinstance(current_user, dict) else current_user.get("email"),
            "current_user": current_user}

# Added by Angelo: change password route
@router.post("/change_password")
def change_password(payload: ChangePassword, current_user=Depends(get_current_user)):
    services = UserPasswordChangeService(current_user, payload)
    result = services.change_password()

    if result == 0:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect"
        )
    elif result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Password updated successfully"}

# Added by Angelo: delete account route (requires current password)
@router.post("/delete_account")
def delete_account(payload: DeleteAccount, current_user=Depends(get_current_user)):
    services = UserDeleteAccountService(current_user, payload)
    result = services.delete_account()

    if result == 0:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect"
        )
    elif result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Account deleted successfully"}

#Added by Angelo: sends reset password email from forgot password flow
@router.post("/forgot_password")
async def forgot_password(payload: ForgotPasswordRequest):
    services = ForgotPasswordService(payload.email)
    return await services.send_reset_email()

# Added by Angelo: handles password reset after user clicks link in reset email
@router.post("/reset_password")
def reset_password(payload: ResetPasswordRequest):
    services = ResetPasswordService(payload.token, payload.new_password, payload.pass2)
    result = services.reset_password()

    if result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Password reset successful"}

#Added by Angelo: simple reset password page opened from link
@router.get("/reset_password_form")
def reset_password_form(token: str):
    return HTMLResponse(f"""
        <html>
            <body style="font-family: Arial; max-width: 460px; margin: 60px auto; padding: 0 16px;">
                <h2 style="margin-bottom: 8px;">Reset Password</h2>
                <p style="color: #666; margin-bottom: 18px;">
                    Enter a new password for your account.
                </p>

                <form method="post" action="/auth/reset_password_form_submit" onsubmit="return validateForm()">
                    <input type="hidden" name="token" value="{token}" />

                    <div style="margin-bottom: 12px;">
                        <label style="font-weight: 700;">New password</label><br/>
                        <input
                            id="new_password"
                            type="password"
                            name="new_password"
                            required
                            minlength="8"
                            maxlength="20"
                            oninput="updateRules()"
                            style="width:100%; padding:10px; margin-top:6px;"
                        />
                        <label style="display:inline-flex; align-items:center; gap:6px; margin-top:8px; font-size:14px; color:#444;">
                            <input
                                type="checkbox"
                                onchange="togglePasswordWithCheckbox('new_password', this)"
                            />
                            Show password
                        </label>
                    </div>

                    <div style="margin-bottom: 12px;">
                        <label style="font-weight: 700;">Confirm password</label><br/>
                        <input
                            id="pass2"
                            type="password"
                            name="pass2"
                            required
                            oninput="updateMatch()"
                            style="width:100%; padding:10px; margin-top:6px;"
                        />
                        <label style="display:inline-flex; align-items:center; gap:6px; margin-top:8px; font-size:14px; color:#444;">
                            <input
                                type="checkbox"
                                onchange="togglePasswordWithCheckbox('pass2', this)"
                            />
                            Show password
                        </label>
                    </div>

                    <div style="border: 1px solid #ccc; border-radius: 10px; padding: 12px; margin-bottom: 12px;">
                        <div style="font-weight: 700; margin-bottom: 8px;">Password requirements</div>
                        <ul style="margin: 0; padding-left: 18px; line-height: 1.7;">
                            <li id="rule-length">8–20 characters</li>
                            <li id="rule-upper">At least 1 uppercase letter</li>
                            <li id="rule-lower">At least 1 lowercase letter</li>
                            <li id="rule-number">At least 1 number</li>
                            <li id="rule-special">At least 1 special character</li>
                            <li id="rule-space">No spaces</li>
                        </ul>
                    </div>

                    <div id="match-error" style="color: #c62828; font-weight: 600; margin-bottom: 12px;"></div>

                    <button type="submit" style="padding:10px 16px;">Reset Password</button>
                </form>

                <script>
                    function setRule(id, ok) {{
                        const el = document.getElementById(id);
                        el.style.color = ok ? "#2e7d32" : "#000";
                        el.style.fontWeight = ok ? "700" : "400";
                    }}

                    function updateRules() {{
                        const pw = document.getElementById("new_password").value;

                        setRule("rule-length", pw.length >= 8 && pw.length <= 20);
                        setRule("rule-upper", /[A-Z]/.test(pw));
                        setRule("rule-lower", /[a-z]/.test(pw));
                        setRule("rule-number", /\\d/.test(pw));
                        setRule("rule-special", /[^A-Za-z0-9]/.test(pw));
                        setRule("rule-space", !/\\s/.test(pw));

                        updateMatch();
                    }}

                    function updateMatch() {{
                        const pw = document.getElementById("new_password").value;
                        const pw2 = document.getElementById("pass2").value;
                        const err = document.getElementById("match-error");

                        if (pw2.length > 0 && pw !== pw2) {{
                            err.textContent = "Passwords do not match";
                        }} else {{
                            err.textContent = "";
                        }}
                    }}

                    function passwordValid(pw) {{
                        return (
                            pw.length >= 8 &&
                            pw.length <= 20 &&
                            /[A-Z]/.test(pw) &&
                            /[a-z]/.test(pw) &&
                            /\\d/.test(pw) &&
                            /[^A-Za-z0-9]/.test(pw) &&
                            !/\\s/.test(pw)
                        );
                    }}

                    function togglePasswordWithCheckbox(inputId, checkbox) {{
                        const input = document.getElementById(inputId);
                        input.type = checkbox.checked ? "text" : "password";
                    }}


                    function validateForm() {{
                        const pw = document.getElementById("new_password").value;
                        const pw2 = document.getElementById("pass2").value;
                        const err = document.getElementById("match-error");

                        if (!passwordValid(pw)) {{
                            err.textContent = "Password does not meet the requirements";
                            return false;
                        }}

                        if (pw !== pw2) {{
                            err.textContent = "Passwords do not match";
                            return false;
                        }}

                        return true;
                    }}
                </script>
            </body>
        </html>
    """)

# Added by Angelo: handles form submission from reset password page
@router.post("/reset_password_form_submit")
def reset_password_form_submit(
    token: str = Form(...),
    new_password: str = Form(...),
    pass2: str = Form(...),
):
    services = ResetPasswordService(token, new_password, pass2)
    result = services.reset_password()

    if result != 1:
        return HTMLResponse(f"""
            <html><body style="font-family: Arial; text-align:center; margin-top:100px;">
                <h3>Reset failed</h3>
                <p>{result}</p>
            </body></html>
        """)

    return HTMLResponse("""
        <html><body style="font-family: Arial; text-align:center; margin-top:100px;">
            <h3>Password reset successful</h3>
            <p>You can return to the app and log in now.</p>
        </body></html>
    """)
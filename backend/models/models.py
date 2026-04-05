from pydantic import BaseModel, model_validator, Field
from typing import Optional
from datetime import datetime #added -sarah
from pydantic import BaseModel #added by Angelo
# Entire file implemented by Ariq Chowdhury

# Pydantic model that requires fields and validates attributes for registration
class Registration(BaseModel):
    email: str 
    password: str = Field(min_length=8)
    pass2: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None

    @model_validator(mode="after")
    def match_pass(self):
        if self.password != self.pass2:
            raise ValueError("Passwords do not match")
        return self


# Returns user email when registration has been successfully completed.
class RegistrationResponse(BaseModel):
    email: str

# Required fields for login
class Login(BaseModel):
    id: str
    email: str
    password: str


#Required fields to get a users saved information, such as session details, personal info, etc
class GetUser(BaseModel):
    name: str
    email: str

#added CreateSession and CreateSessionResponse classes -Sarah
class CreateSession(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    language_code: str = Field(min_length=2, max_length=5)  

class CreateSessionResponse(BaseModel):
    id: int
    user_id: int
    name: str
    language_code: str
    start_time: datetime
    created_at: datetime
    updated_at: datetime
    duration_ms: int 

#delta_ms represents the active time spent on the recording screen 
class SessionDurationUpdate(BaseModel):
    delta_ms: int

# added upload custom passage class -sarah
class UploadCustomPassageResponse(BaseModel):
    reference_passage_id: int
    reference_audio_id: int
    audio_url: str

class LibraryPassage(BaseModel):
    reference_passage_id: int
    title: str
    passage_text: str
    language_code: str
    source: str
    difficulty: Optional[str] = None
    audio_url: Optional[str] = None

class LibraryPassagesResponse(BaseModel):
    passages: list[LibraryPassage]
    
# Ariq
# Required fields to insert an attempt into the database
class InsertAttempt(BaseModel):
    session_id: int
    reference_passage_id: int
    score: int
    user_audio_url: str

# added by Angelo: change password model for settings screen
class ChangePassword(BaseModel):
    current_password: str
    new_password: str
    pass2: str

# added by Angelo: delete account model for settings screen
class DeleteAccount(BaseModel):
    current_password: str

# added by Angelo: forgot password and reset password models for forgot password flow
class ForgotPasswordRequest(BaseModel):
    email: str

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8)
    pass2: str

    @model_validator(mode="after")
    def match_pass(self):
        if self.new_password != self.pass2:
            raise ValueError("Passwords do not match")
        return self
    
class SessionRename(BaseModel):
    name: str

# Added by Angelo: response for starting async custom upload job
class UploadJobCreateResponse(BaseModel):
    job_id: str
    status: str
    stage: str
    progress_percent: int
    message: str

# Added by Angelo: response for polling async custom upload job status
class UploadJobStatusResponse(BaseModel):
    job_id: str
    status: str
    stage: str
    progress_percent: int
    message: str
    error_message: Optional[str] = None
    reference_passage_id: Optional[int] = None
    
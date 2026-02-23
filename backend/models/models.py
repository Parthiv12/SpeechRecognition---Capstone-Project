from pydantic import BaseModel, model_validator, Field
from typing import Optional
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
    email: str
    password: str


#Required fields to get a users saved information, such as session details, personal info, etc
class GetUser(BaseModel):
    name: str

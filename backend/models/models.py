from pydantic import BaseModel, model_validator, Field

class Registration(BaseModel):
    email: str 
    password: str = Field(min_length=8)
    pass2: str
    first_name: str = Field(min_length=2)
    last_name: str = Field(min_length=2)

    @model_validator(mode="after")
    def match_pass(self):
        if self.password != self.pass2:
            raise ValueError("Passwords do not match")
        return self


class RegistrationResponse(BaseModel):
    email: str

class Login(BaseModel):
    email: str
    password: str
    name: str

class GetUser(BaseModel):
    name: str
from fastapi import Depends
from backend.services.auth_service import *
from backend.models.models import *
from fastapi import HTTPException, status, APIRouter
from backend.security import *


#Entire file implemented by Ariq Chowdhury

router = APIRouter()

#Protected Route, only can be accessed by logged in user
@router.get('/home', response_model=GetUser)
def home(current_user: GetUser = Depends(get_current_user)):
    return current_user
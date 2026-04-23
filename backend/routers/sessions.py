# This file defines session-related API routes for the SpeechMatch backend.
# It connects frontend requests to backend services, including:
# - creating sessions
# - retrieving session history and details
# - renaming and deleting sessions
# - updating tracked session duration
#
# Sarah implemented session creation and session duration update routing.
# Angelo implemented session history, session details, rename, and delete routing.

from backend.security import get_current_user
from backend.services.session_service import *
from backend.models.models import *
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

router = APIRouter()

oauth2 = OAuth2PasswordBearer(tokenUrl="auth/login") 

# Added by Sarah: creates a new session for the authenticated user
@router.post("/sessions", response_model=CreateSessionResponse)
def create_session(session: CreateSession, token: str = Depends(oauth2)):
    service = CreateSessionService(token, session)
    return service.create_session()

# Added by Angelo: returns current user's session history for dashboard
@router.get("/sessions/history")
def get_session_history(current_user=Depends(get_current_user)):
    services = SessionHistoryService(current_user)
    return services.get_history()

# Added by Angelo: rename an existing session
@router.patch("/sessions/{session_id}")
def rename_session(session_id: int, payload: SessionRename, current_user=Depends(get_current_user)):
    services = SessionRenameService(current_user, session_id, payload)
    result = services.rename()

    if result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Session updated successfully"}

# Added by Angelo: delete a session and related attempts/results
@router.delete("/sessions/{session_id}")
def delete_session(session_id: int, current_user=Depends(get_current_user)):
    services = SessionDeleteService(current_user, session_id)
    result = services.delete()

    if result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Session deleted successfully"}

# Added by Angelo: Router for fetching session details
@router.get("/sessions/{session_id}")
def get_session_details(session_id: int, current_user=Depends(get_current_user)):
    # Reuse the authenticated user object from the dependency so the service can
    # enforce ownership before returning any session attempts or scores
    service = SessionDetailsService(current_user, session_id)
    return service.get_details()

# Added by Sarah: updating session time based off of the time spent on the recording screen.
# This was chosen because the user may spend extra time reading and practicing in addition to recording audio.
@router.patch("/sessions/{session_id}/duration")
def update_session_duration(
    session_id: int,
    payload: SessionDurationUpdate,
    current_user=Depends(get_current_user)
):
    service = SessionDurationService(current_user, session_id, payload)
    result = service.update_duration()

    if result != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result
        )

    return {"message": "Session duration updated successfully"}

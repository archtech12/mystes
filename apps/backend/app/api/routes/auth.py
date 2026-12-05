"""User authentication, session lifecycle, role management, and activity logging endpoints."""

from datetime import datetime
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.auth import (
    extract_token,
    get_current_user,
    require_role,
    require_terminal_auth,
)
from app.database.session import get_db
from app.models.auth import User, UserActivityLog, UserRole
from app.services.user_service import AuthenticationError, UserService

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str
    password: str
    device_id: str | None = None


class PinLoginRequest(BaseModel):
    pin: str
    device_id: str | None = None


class UsernamePinLoginRequest(BaseModel):
    username: str
    pin: str
    device_id: str | None = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    full_name: str
    role: str
    is_active: bool
    is_owner: bool
    created_at: datetime
    last_login_at: datetime | None = None


class LoginResponse(BaseModel):
    token: str
    user: UserResponse
    expires_at: datetime


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    full_name: str = Field(min_length=2, max_length=100)
    role: UserRole = UserRole.CASHIER
    password: str = Field(min_length=6, max_length=100)
    pin: str | None = Field(default=None, max_length=10)


class UserUpdate(BaseModel):
    full_name: str | None = None
    role: UserRole | None = None
    password: str | None = Field(default=None, min_length=6)
    pin: str | None = Field(default=None, max_length=10)


class UserStatusUpdate(BaseModel):
    is_active: bool


class ActivityLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int | None
    action: str
    resource_type: str | None
    resource_id: str | None
    details: str | None
    created_at: datetime


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
    _terminal: str = Depends(require_terminal_auth),
) -> LoginResponse:
    svc = UserService(db)
    try:
        user = svc.authenticate_password(payload.username, payload.password)
        session = svc.create_session(user.id, device_id=payload.device_id)
        return LoginResponse(
            token=session.token,
            user=UserResponse.model_validate(user),
            expires_at=session.expires_at,
        )
    except AuthenticationError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e


@router.post("/quick-login", response_model=LoginResponse)
def quick_login(
    payload: PinLoginRequest,
    db: Session = Depends(get_db),
    _terminal: str = Depends(require_terminal_auth),
) -> LoginResponse:
    svc = UserService(db)
    try:
        user = svc.authenticate_pin(payload.pin)
        session = svc.create_session(user.id, device_id=payload.device_id)
        return LoginResponse(
            token=session.token,
            user=UserResponse.model_validate(user),
            expires_at=session.expires_at,
        )
    except AuthenticationError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e


@router.post("/pin-login", response_model=LoginResponse)
def pin_login(
    payload: UsernamePinLoginRequest,
    db: Session = Depends(get_db),
    _terminal: str = Depends(require_terminal_auth),
) -> LoginResponse:
    """Username + PIN sign in used by the STES Mobile app."""
    svc = UserService(db)
    try:
        user = svc.authenticate_username_pin(payload.username, payload.pin)
        session = svc.create_session(user.id, device_id=payload.device_id)
        return LoginResponse(
            token=session.token,
            user=UserResponse.model_validate(user),
            expires_at=session.expires_at,
        )
    except AuthenticationError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e


@router.post("/logout")
def logout(
    token: str | None = Depends(extract_token),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if token:
        UserService(db).revoke_session(token)
    return {"status": "logged_out"}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.get(
    "/users",
    response_model=list[UserResponse],
    dependencies=[Depends(require_role(UserRole.OWNER, UserRole.MANAGER))],
)
def list_users(db: Session = Depends(get_db)) -> list[User]:
    return UserService(db).list_users()


@router.post(
    "/users",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_role(UserRole.OWNER, UserRole.MANAGER))],
)
def create_user(payload: UserCreate, db: Session = Depends(get_db)) -> User:
    svc = UserService(db)
    try:
        return svc.create_user(
            username=payload.username,
            full_name=payload.full_name,
            role=payload.role,
            password=payload.password,
            pin=payload.pin,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e


@router.put(
    "/users/{user_id}",
    response_model=UserResponse,
    dependencies=[Depends(require_role(UserRole.OWNER, UserRole.MANAGER))],
)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
) -> User:
    svc = UserService(db)
    try:
        return svc.update_user(
            user_id=user_id,
            full_name=payload.full_name,
            role=payload.role,
            password=payload.password,
            pin=payload.pin,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e


@router.patch(
    "/users/{user_id}/status",
    response_model=UserResponse,
    dependencies=[Depends(require_role(UserRole.OWNER, UserRole.MANAGER))],
)
def set_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
) -> User:
    svc = UserService(db)
    try:
        return svc.set_user_status(user_id, payload.is_active)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e


@router.get(
    "/activity",
    response_model=list[ActivityLogResponse],
    dependencies=[
        Depends(require_role(UserRole.OWNER, UserRole.MANAGER, UserRole.AUDITOR))
    ],
)
def list_activity(
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    db: Session = Depends(get_db),
) -> list[UserActivityLog]:
    return UserService(db).list_activity_logs(limit=limit)

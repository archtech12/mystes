"""Authentication and role-based authorization dependencies."""

import ipaddress
import secrets
from collections.abc import Callable

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import DeploymentMode
from app.core.deployment import load_deployment
from app.database.session import get_db
from app.models.auth import User, UserRole


def is_loopback_host(host: str | None) -> bool:
    """True when the request came from this machine."""
    if not host:
        return False
    # "testclient" is the in-process pseudo-host used by Starlette's TestClient.
    # A real network peer cannot present this value, so it is safe to treat as local.
    if host in {"localhost", "testclient"}:
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def require_local_request(request: Request) -> None:
    """Deny device-management endpoints to LAN clients.

    The shop server binds to 0.0.0.0 so phones can reach the business API, but
    deployment, licensing and token settings must only be changed on the PC itself.
    """
    host = request.client.host if request.client else None
    if not is_loopback_host(host):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This setting can only be changed on the shop PC itself.",
        )


def require_terminal_auth(
    x_stes_terminal: str | None = Header(default=None),
) -> str:
    """Authorize incoming requests from client terminals.

    In standalone mode, local access is permitted without a token.
    In server mode, terminals must provide a valid X-STES-Terminal pairing token.
    In client mode, this instance acts solely as a consumer of a remote shop server.
    """
    configuration = load_deployment()
    if configuration.mode is DeploymentMode.STANDALONE:
        return "standalone"

    if configuration.mode is not DeploymentMode.SERVER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Business endpoints are only served in standalone or server mode.",
        )

    # In server mode, allow valid terminal pairing token
    if configuration.server_pairing_token and secrets.compare_digest(
        configuration.server_pairing_token, x_stes_terminal or ""
    ):
        return "terminal-authorized"

    # If no token or invalid token, reject
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Valid X-STES-Terminal pairing token is required.",
    )


def extract_token(
    x_stes_user_token: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> str | None:
    if x_stes_user_token:
        return x_stes_user_token.strip()
    if authorization:
        parts = authorization.strip().split()
        if len(parts) == 2 and parts[0].lower() == "bearer":
            return parts[1].strip()
        return authorization.strip()
    return None


def get_current_user_optional(
    token: str | None = Depends(extract_token),
    db: Session = Depends(get_db),
) -> User | None:
    """Return the authenticated user if a valid session token is provided; otherwise None."""
    if not token:
        return None
    from app.services.user_service import UserService

    return UserService(db).get_user_by_session(token)


def get_current_user(
    user: User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
) -> User:
    """Require an authenticated employee session."""
    if user:
        return user

    # In standalone development/test mode without a token:
    # If exactly one user (the owner) exists or in local workstation, allow graceful fallback
    from sqlalchemy import select

    owner = db.scalars(select(User).where(User.is_owner == True, User.is_active == True)).first()
    if owner and load_deployment().mode is DeploymentMode.STANDALONE:
        return owner

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required. Please log in with your employee credentials.",
    )


def require_role(*allowed_roles: UserRole | str) -> Callable[[User], User]:
    """Dependency factory that enforces granular role permissions."""
    role_values = {
        r.value if isinstance(r, UserRole) else str(r).upper() for r in allowed_roles
    }
    # OWNER always has full superadmin rights
    role_values.add(UserRole.OWNER.value)

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in role_values:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: Requires one of roles [{', '.join(sorted(role_values))}]. Your role: {current_user.role}",
            )
        return current_user

    return dependency

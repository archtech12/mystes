"""User management, authentication, session lifecycle, and activity auditing service."""

from datetime import datetime, timezone
from sqlalchemy import select, desc
from sqlalchemy.orm import Session

from app.core.security import (
    default_session_expiry,
    generate_session_token,
    hash_secret,
    verify_secret,
)
from app.models.auth import User, UserActivityLog, UserRole, UserSession


class AuthenticationError(ValueError):
    """Raised when authentication credentials fail."""


class AuthorizationError(PermissionError):
    """Raised when an action is prohibited for the user's role."""


class UserService:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, user_id: int) -> User | None:
        return self.db.get(User, user_id)

    def get_by_username(self, username: str) -> User | None:
        return self.db.scalars(
            select(User).where(User.username == username.strip().lower())
        ).first()

    def create_user(
        self,
        username: str,
        full_name: str,
        role: UserRole | str,
        password: str,
        pin: str | None = None,
        is_owner: bool = False,
    ) -> User:
        username_clean = username.strip().lower()
        if not username_clean:
            raise ValueError("Username cannot be empty.")
        if len(password) < 6:
            raise ValueError("Password must be at least 6 characters.")
        if self.get_by_username(username_clean):
            raise ValueError(f"Username '{username_clean}' is already registered.")

        role_str = role.value if isinstance(role, UserRole) else str(role).upper()
        if role_str not in [r.value for r in UserRole]:
            raise ValueError(f"Invalid role: {role_str}")

        user = User(
            username=username_clean,
            full_name=full_name.strip(),
            role=role_str,
            password_hash=hash_secret(password),
            pin_hash=hash_secret(pin.strip()) if pin and pin.strip() else None,
            is_active=True,
            is_owner=is_owner,
        )
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)

        self.log_activity(
            user_id=user.id,
            action="USER_CREATED",
            resource_type="user",
            resource_id=str(user.id),
            details=f"User {user.username} created with role {user.role}",
        )
        return user

    def authenticate_password(self, username: str, password: str) -> User:
        user = self.get_by_username(username)
        if not user:
            raise AuthenticationError("Invalid username or password.")
        if not user.is_active:
            raise AuthenticationError("Account is suspended. Contact store management.")
        if not verify_secret(password, user.password_hash):
            raise AuthenticationError("Invalid username or password.")

        user.last_login_at = datetime.now(timezone.utc)
        self.db.commit()
        return user

    def authenticate_pin(self, pin: str) -> User:
        users = self.db.scalars(select(User).where(User.is_active == True)).all()
        for u in users:
            if u.pin_hash and verify_secret(pin, u.pin_hash):
                u.last_login_at = datetime.now(timezone.utc)
                self.db.commit()
                return u
        raise AuthenticationError("Invalid PIN.")

    def authenticate_username_pin(self, username: str, pin: str) -> User:
        """Authenticate a phone/staff user with their username and PIN."""
        user = self.get_by_username(username)
        if not user:
            raise AuthenticationError("Invalid username or PIN.")
        if not user.is_active:
            raise AuthenticationError("Account is suspended. Contact store management.")
        if not user.pin_hash or not verify_secret(pin, user.pin_hash):
            raise AuthenticationError("Invalid username or PIN.")

        user.last_login_at = datetime.now(timezone.utc)
        self.db.commit()
        return user

    def create_session(self, user_id: int, device_id: str | None = None) -> UserSession:
        user = self.get_by_id(user_id)
        if not user or not user.is_active:
            raise AuthenticationError("User is inactive or not found.")

        token = generate_session_token()
        session = UserSession(
            user_id=user_id,
            token=token,
            device_id=device_id,
            expires_at=default_session_expiry(hours=24),
            is_revoked=False,
        )
        self.db.add(session)
        self.db.commit()
        self.db.refresh(session)

        self.log_activity(
            user_id=user_id,
            action="LOGIN",
            resource_type="session",
            resource_id=str(session.id),
            details=f"Device: {device_id or 'Local'}",
        )
        return session

    def get_user_by_session(self, token: str) -> User | None:
        if not token:
            return None
        session = self.db.scalars(
            select(UserSession).where(
                UserSession.token == token,
                UserSession.is_revoked == False,
            )
        ).first()
        if not session:
            return None

        # Check expiry
        now = datetime.now(timezone.utc)
        expires_at = session.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < now:
            session.is_revoked = True
            self.db.commit()
            return None

        user = self.db.get(User, session.user_id)
        if not user or not user.is_active:
            return None
        return user

    def revoke_session(self, token: str) -> None:
        session = self.db.scalars(
            select(UserSession).where(UserSession.token == token)
        ).first()
        if session:
            session.is_revoked = True
            self.db.commit()
            self.log_activity(
                user_id=session.user_id,
                action="LOGOUT",
                resource_type="session",
                resource_id=str(session.id),
                details="Session revoked",
            )

    def list_users(self) -> list[User]:
        return list(self.db.scalars(select(User).order_by(User.id)).all())

    def update_user(
        self,
        user_id: int,
        full_name: str | None = None,
        role: UserRole | str | None = None,
        password: str | None = None,
        pin: str | None = None,
    ) -> User:
        user = self.get_by_id(user_id)
        if not user:
            raise ValueError("User not found.")

        if full_name:
            user.full_name = full_name.strip()
        if role:
            role_str = role.value if isinstance(role, UserRole) else str(role).upper()
            if user.is_owner and role_str != UserRole.OWNER.value:
                raise ValueError("Cannot demote primary business owner.")
            user.role = role_str
        if password:
            if len(password) < 6:
                raise ValueError("Password must be at least 6 characters.")
            user.password_hash = hash_secret(password)
        if pin is not None:
            user.pin_hash = hash_secret(pin.strip()) if pin.strip() else None

        self.db.commit()
        self.db.refresh(user)
        self.log_activity(
            user_id=user.id,
            action="USER_UPDATED",
            resource_type="user",
            resource_id=str(user.id),
            details="Profile/credentials updated",
        )
        return user

    def set_user_status(self, user_id: int, is_active: bool) -> User:
        user = self.get_by_id(user_id)
        if not user:
            raise ValueError("User not found.")
        if user.is_owner and not is_active:
            raise ValueError("Cannot suspend primary business owner.")
        user.is_active = is_active
        self.db.commit()
        self.db.refresh(user)

        self.log_activity(
            user_id=user.id,
            action="USER_ACTIVATED" if is_active else "USER_SUSPENDED",
            resource_type="user",
            resource_id=str(user.id),
            details=f"Account {'activated' if is_active else 'suspended'}",
        )
        return user

    def log_activity(
        self,
        user_id: int | None,
        action: str,
        resource_type: str | None = None,
        resource_id: str | None = None,
        details: str | None = None,
        ip_address: str | None = None,
    ) -> UserActivityLog:
        log = UserActivityLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details,
            ip_address=ip_address,
        )
        self.db.add(log)
        self.db.commit()
        return log

    def list_activity_logs(self, limit: int = 50) -> list[UserActivityLog]:
        return list(
            self.db.scalars(
                select(UserActivityLog).order_by(desc(UserActivityLog.id)).limit(limit)
            ).all()
        )

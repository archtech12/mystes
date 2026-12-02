"""Security utilities for user authentication, password hashing, and token generation."""

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

ITERATIONS = 100_000
ALGORITHM = "sha256"


def hash_secret(secret: str) -> str:
    """Hash password or PIN with PBKDF2-HMAC-SHA256 and a random 16-byte salt."""
    salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac(
        ALGORITHM,
        secret.encode("utf-8"),
        salt.encode("utf-8"),
        ITERATIONS,
    )
    return f"pbkdf2_{ALGORITHM}${salt}${key.hex()}"


def verify_secret(secret: str, hashed: str) -> bool:
    """Verify password or PIN against PBKDF2-HMAC-SHA256 hash."""
    if not hashed or not secret:
        return False
    try:
        parts = hashed.split("$")
        if len(parts) != 3 or not parts[0].startswith("pbkdf2_"):
            return False
        algorithm = parts[0].replace("pbkdf2_", "")
        salt = parts[1]
        expected_key = parts[2]
        computed_key = hashlib.pbkdf2_hmac(
            algorithm,
            secret.encode("utf-8"),
            salt.encode("utf-8"),
            ITERATIONS,
        ).hex()
        return hmac.compare_digest(expected_key, computed_key)
    except Exception:
        return False


def generate_session_token() -> str:
    """Generate a high-entropy 64-character URL-safe session token."""
    return secrets.token_hex(32)


def default_session_expiry(hours: int = 12) -> datetime:
    """Session expiry timestamp."""
    return datetime.now(timezone.utc) + timedelta(hours=hours)

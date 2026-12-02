"""Local Ed25519 entitlement verification, 30-day trial, clock-rollback guard, and read-only gating."""

import base64
import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from fastapi import HTTPException, status
from pydantic import BaseModel

from app.core.config import DeploymentMode
from app.core.deployment import load_deployment
from app.core.device_identity import get_or_create_device_identity
from app.core.dpapi import dpapi_protect, dpapi_unprotect, licensing_dir
from app.core.licensing_keys import NURIX_PUBLIC_KEYS, canonical_json_bytes

TRIAL_DAYS = 30
CLOCK_SKEW_TOLERANCE = timedelta(minutes=5)


class LicenceStatus(BaseModel):
    status: Literal[
        "UNACTIVATED",
        "TRIAL",
        "ACTIVE",
        "OFFLINE_GRACE",
        "EXPIRED",
        "SUSPENDED",
        "REVOKED",
        "CLOCK_TAMPERED",
        "INVALID",
    ]
    is_operational: bool
    read_only: bool
    edition: str | None = None
    business_id: str | None = None
    device_id: str
    device_pubkey: str
    fingerprint_hash: str
    days_remaining: int = 0
    expires_at: str | None = None
    offline_valid_until: str | None = None
    trial_used: bool = False
    detail: str
    warning: str | None = None


def _parse_iso(ts: str) -> datetime:
    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _read_dpapi_json(filename: str) -> dict | None:
    path = licensing_dir() / filename
    if not path.exists():
        return None
    try:
        raw = dpapi_unprotect(path.read_bytes())
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


def _write_dpapi_json(filename: str, data: dict) -> None:
    path = licensing_dir() / filename
    raw = json.dumps(data, separators=(",", ":")).encode("utf-8")
    path.write_bytes(dpapi_protect(raw))


def _check_and_update_anchor(now: datetime, *, min_sequence: int = 0) -> tuple[bool, int]:
    """Detect backward clock tampering and track monotonic sequence number."""
    anchor = _read_dpapi_json("anchor.dat") or {}
    max_seq = int(anchor.get("max_sequence_num", 0))
    last_seen_str = anchor.get("last_seen_utc")
    if last_seen_str:
        last_seen = _parse_iso(last_seen_str)
        if now < (last_seen - CLOCK_SKEW_TOLERANCE):
            return False, max_seq

    next_seq = max(max_seq, min_sequence)
    next_time = now
    if last_seen_str:
        last_seen = _parse_iso(last_seen_str)
        if last_seen > next_time:
            next_time = last_seen

    _write_dpapi_json(
        "anchor.dat",
        {"last_seen_utc": next_time.isoformat(), "max_sequence_num": next_seq},
    )
    return True, next_seq


def verify_signed_entitlement_payload(
    envelope: dict,
    *,
    expected_device_pubkey: str,
    min_sequence: int = 0,
) -> dict:
    """Verify Ed25519 signature and device/product/sequence bindings on a .stes-lic envelope."""
    ent = envelope.get("entitlement")
    sig_b64 = envelope.get("signature")
    if not isinstance(ent, dict) or not isinstance(sig_b64, str):
        raise ValueError("Malformed entitlement package.")

    key_id = ent.get("key_id")
    pub_b64 = NURIX_PUBLIC_KEYS.get(str(key_id))
    if not pub_b64:
        raise ValueError(f"Unknown signing key ID: {key_id}")

    pub_key = Ed25519PublicKey.from_public_bytes(base64.b64decode(pub_b64))
    try:
        pub_key.verify(base64.b64decode(sig_b64), canonical_json_bytes(ent))
    except InvalidSignature as err:
        raise ValueError("Invalid entitlement signature. Package may be forged or modified.") from err

    if ent.get("product_id") != "STES":
        raise ValueError("Entitlement is not issued for STES.")
    if ent.get("device_pubkey") != expected_device_pubkey:
        raise ValueError("Entitlement is bound to a different computer.")
    seq = int(ent.get("sequence_num", 0))
    if seq < min_sequence:
        raise ValueError("Outdated or replayed entitlement sequence number.")

    issued_at = _parse_iso(ent["issued_at"])
    if datetime.now(UTC) < (issued_at - CLOCK_SKEW_TOLERANCE):
        raise ValueError("System clock is earlier than entitlement issuance timestamp.")

    return envelope


def get_licence_status() -> LicenceStatus:
    """Evaluate active entitlement or trial locally (100% offline-capable)."""
    identity = get_or_create_device_identity()
    now = datetime.now(UTC)
    trial_data = _read_dpapi_json("trial.dat")
    trial_used = trial_data is not None

    clock_ok, max_seq = _check_and_update_anchor(now)
    if not clock_ok:
        return LicenceStatus(
            status="CLOCK_TAMPERED",
            is_operational=False,
            read_only=True,
            device_id=identity.device_id,
            device_pubkey=identity.device_pubkey,
            fingerprint_hash=identity.fingerprint_hash,
            trial_used=trial_used,
            detail="System clock rollback detected. Restore the correct date/time or import a fresh Nurix entitlement.",
        )

    # 1. Check signed entitlement first
    ent_envelope = _read_dpapi_json("entitlement.dat")
    if ent_envelope:
        try:
            verified = verify_signed_entitlement_payload(
                ent_envelope,
                expected_device_pubkey=identity.device_pubkey,
                min_sequence=max_seq,
            )
            ent = verified["entitlement"]
            sub_status = str(ent.get("subscription_status", "ACTIVE")).upper()
            sub_exp = _parse_iso(ent["subscription_expires_at"])
            off_exp = _parse_iso(ent["offline_valid_until"])
            grace_exp = _parse_iso(ent.get("offline_grace_until", ent["offline_valid_until"]))

            if sub_status in ("SUSPENDED", "REVOKED"):
                return LicenceStatus(
                    status=sub_status,  # type: ignore[arg-type]
                    is_operational=False,
                    read_only=True,
                    edition=ent.get("edition"),
                    business_id=ent.get("business_id"),
                    device_id=identity.device_id,
                    device_pubkey=identity.device_pubkey,
                    fingerprint_hash=identity.fingerprint_hash,
                    expires_at=sub_exp.isoformat(),
                    offline_valid_until=off_exp.isoformat(),
                    trial_used=trial_used,
                    detail=f"Licence is {sub_status.lower()}. Contact Nurix Solution support.",
                )

            if now > sub_exp or now > grace_exp:
                return LicenceStatus(
                    status="EXPIRED",
                    is_operational=False,
                    read_only=True,
                    edition=ent.get("edition"),
                    business_id=ent.get("business_id"),
                    device_id=identity.device_id,
                    device_pubkey=identity.device_pubkey,
                    fingerprint_hash=identity.fingerprint_hash,
                    expires_at=sub_exp.isoformat(),
                    offline_valid_until=off_exp.isoformat(),
                    trial_used=trial_used,
                    detail="Subscription or offline validity window has expired. STES is in read-only mode.",
                )

            if now > off_exp:
                days_left = max(0, (grace_exp - now).days)
                return LicenceStatus(
                    status="OFFLINE_GRACE",
                    is_operational=True,
                    read_only=False,
                    edition=ent.get("edition"),
                    business_id=ent.get("business_id"),
                    device_id=identity.device_id,
                    device_pubkey=identity.device_pubkey,
                    fingerprint_hash=identity.fingerprint_hash,
                    days_remaining=days_left,
                    expires_at=sub_exp.isoformat(),
                    offline_valid_until=off_exp.isoformat(),
                    trial_used=trial_used,
                    detail="Operating in offline grace period.",
                    warning=f"Offline grace expires in {days_left} day(s). Import a renewed entitlement soon.",
                )

            days_left = max(0, (sub_exp - now).days)
            warning = None
            if (off_exp - now).days <= 7:
                warning = f"Offline verification expires in {max(0, (off_exp - now).days)} day(s)."
            return LicenceStatus(
                status="ACTIVE",
                is_operational=True,
                read_only=False,
                edition=ent.get("edition"),
                business_id=ent.get("business_id"),
                device_id=identity.device_id,
                device_pubkey=identity.device_pubkey,
                fingerprint_hash=identity.fingerprint_hash,
                days_remaining=days_left,
                expires_at=sub_exp.isoformat(),
                offline_valid_until=off_exp.isoformat(),
                trial_used=trial_used,
                detail="Licensed and verified offline.",
                warning=warning,
            )
        except ValueError as err:
            return LicenceStatus(
                status="INVALID",
                is_operational=False,
                read_only=True,
                device_id=identity.device_id,
                device_pubkey=identity.device_pubkey,
                fingerprint_hash=identity.fingerprint_hash,
                trial_used=trial_used,
                detail=str(err),
            )

    # 2. Check 30-day local trial
    if trial_data:
        if trial_data.get("device_pubkey") != identity.device_pubkey:
            return LicenceStatus(
                status="INVALID",
                is_operational=False,
                read_only=True,
                device_id=identity.device_id,
                device_pubkey=identity.device_pubkey,
                fingerprint_hash=identity.fingerprint_hash,
                trial_used=True,
                detail="Trial record does not match this device.",
            )
        exp = _parse_iso(trial_data["expires_at"])
        if now > exp:
            return LicenceStatus(
                status="EXPIRED",
                is_operational=False,
                read_only=True,
                edition="TRIAL",
                device_id=identity.device_id,
                device_pubkey=identity.device_pubkey,
                fingerprint_hash=identity.fingerprint_hash,
                expires_at=exp.isoformat(),
                trial_used=True,
                detail="30-day free trial has expired. Activate a Nurix Solution licence to continue mutations.",
            )
        days_left = max(1, (exp - now).days) if (exp - now).total_seconds() > 0 else 0
        return LicenceStatus(
            status="TRIAL",
            is_operational=True,
            read_only=False,
            edition="TRIAL",
            device_id=identity.device_id,
            device_pubkey=identity.device_pubkey,
            fingerprint_hash=identity.fingerprint_hash,
            days_remaining=days_left,
            expires_at=exp.isoformat(),
            trial_used=True,
            detail=f"30-day free trial active ({days_left} day(s) remaining).",
        )

    return LicenceStatus(
        status="UNACTIVATED",
        is_operational=False,
        read_only=True,
        device_id=identity.device_id,
        device_pubkey=identity.device_pubkey,
        fingerprint_hash=identity.fingerprint_hash,
        trial_used=False,
        detail="STES is not activated on this device. Start your 30-day trial or import a Nurix licence.",
    )


def start_local_trial() -> LicenceStatus:
    """Start a non-resettable 30-day trial stored in DPAPI-protected %PROGRAMDATA%\\STES."""
    identity = get_or_create_device_identity()
    if _read_dpapi_json("trial.dat") is not None:
        raise ValueError("A 30-day free trial has already been used on this computer.")

    now = datetime.now(UTC)
    expires = now + timedelta(days=TRIAL_DAYS)
    _write_dpapi_json(
        "trial.dat",
        {
            "trial_id": f"trl_{uuid.uuid4().hex[:12]}",
            "device_id": identity.device_id,
            "device_pubkey": identity.device_pubkey,
            "fingerprint_hash": identity.fingerprint_hash,
            "started_at": now.isoformat(),
            "expires_at": expires.isoformat(),
        },
    )
    _check_and_update_anchor(now)
    return get_licence_status()


def export_activation_request() -> dict:
    """Generate an offline .stes-req payload for Nurix Solution to sign."""
    identity = get_or_create_device_identity()
    cfg = load_deployment()
    role = "SERVER" if cfg.mode is DeploymentMode.SERVER else "CLIENT" if cfg.mode is DeploymentMode.CLIENT else "STANDALONE"
    return {
        "product_code": "STES",
        "device_id": identity.device_id,
        "device_pubkey": identity.device_pubkey,
        "fingerprint_hash": identity.fingerprint_hash,
        "hostname_label": identity.hostname_label,
        "device_role": role,
        "request_nonce": str(uuid.uuid4()),
        "requested_at": datetime.now(UTC).isoformat(),
    }


def activate_with_signed_entitlement(envelope: dict) -> LicenceStatus:
    """Verify and persist a signed .stes-lic entitlement envelope."""
    identity = get_or_create_device_identity()
    anchor = _read_dpapi_json("anchor.dat") or {}
    max_seq = int(anchor.get("max_sequence_num", 0))

    verified = verify_signed_entitlement_payload(
        envelope,
        expected_device_pubkey=identity.device_pubkey,
        min_sequence=max_seq,
    )
    ent = verified["entitlement"]
    seq = int(ent.get("sequence_num", 1))
    server_time_str = verified.get("server_time") or ent["issued_at"]
    server_time = _parse_iso(server_time_str)

    # Reset/advance anchor using signed server_time so legitimate renewal recovers from clock issues
    _write_dpapi_json(
        "anchor.dat",
        {
            "last_seen_utc": max(datetime.now(UTC), server_time).isoformat(),
            "max_sequence_num": max(max_seq, seq),
        },
    )
    _write_dpapi_json("entitlement.dat", verified)
    return get_licence_status()


def require_active_licence() -> LicenceStatus:
    """FastAPI dependency blocking business mutations when STES is unactivated or expired."""
    st = get_licence_status()
    if not st.is_operational:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Licence enforcement ({st.status}): {st.detail}",
        )
    return st

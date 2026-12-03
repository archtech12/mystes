"""Nurix Solutions — Official Website, Customer Portal & STES Licensing Platform.

Single integrated FastAPI service + central SQLite/PostgreSQL-ready database:
1. Public Company Website (/) — Nurix Solutions, School Management System, STES 2.0 ERP.
2. Customer Portal (/portal & /api/portal/*) — Customer registration/login, subscriptions,
   device seat management, customer-scoped .stes-req -> .stes-lic signing, and renewals.
3. Administration Portal (/admin & /api/admin/*) — Restricted NURIX_ADMIN interface for
   customers, licences, plans, payments, device seats, and audit logs.
4. Device Licensing API v1 (/api/licensing/v1/*) — Online activation & validation for STES 2.0.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent.parent
DEFAULT_KEY_DIR = REPO_ROOT / "tools" / "nurix-licence-issuer" / "keys"
DEFAULT_KEY_ID = os.environ.get("NURIX_KEY_ID", "nurix-ed25519-2026-01")
DEFAULT_PRIV_KEY_PATH = Path(
    os.environ.get("NURIX_PRIV_KEY_PATH", str(DEFAULT_KEY_DIR / f"{DEFAULT_KEY_ID}.priv.pem"))
)
PRIV_KEY_PEM_ENV = os.environ.get("NURIX_PRIV_KEY_PEM", "").strip()
DB_PATH = Path(os.environ.get("NURIX_PORTAL_DB", str(BASE_DIR / "portal.db")))
ADMIN_PASSWORD = os.environ.get("NURIX_PORTAL_PASSWORD", "nurix-admin-2026")
OPS_PASSWORD = os.environ.get("NURIX_OPS_PASSWORD", "nurix-ops-2026")
TOKEN_SECRET = os.environ.get("NURIX_PORTAL_SECRET", "nurix-portal-dev-secret-change-in-prod").encode("utf-8")
PAYSTACK_SECRET_KEY = os.environ.get("PAYSTACK_SECRET_KEY", "").strip()
PORTAL_PUBLIC_URL = os.environ.get("NURIX_PORTAL_PUBLIC_URL", "http://localhost:8100").rstrip("/")
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("NURIX_ALLOWED_ORIGINS", "*").split(",")
    if o.strip()
]

EDITION_FEATURES: dict[str, list[str]] = {
    "STANDARD": ["POS", "INVENTORY", "CUSTOMERS", "REPORTS"],
    "PRO": ["POS", "INVENTORY", "FINANCE", "CUSTOMERS", "REPORTS", "LAN_SERVER"],
    "ENTERPRISE": ["POS", "INVENTORY", "FINANCE", "CUSTOMERS", "REPORTS", "LAN_SERVER", "MULTI_BRANCH"],
}

app = FastAPI(title="Nurix Solutions — Website & STES Licensing Platform", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


def canonical_bytes(payload: dict[str, Any]) -> bytes:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _load_private_key() -> Ed25519PrivateKey:
    if PRIV_KEY_PEM_ENV:
        pem_bytes = PRIV_KEY_PEM_ENV.replace("\\n", "\n").encode("utf-8")
        priv = serialization.load_pem_private_key(pem_bytes, password=None)
    else:
        if not DEFAULT_PRIV_KEY_PATH.exists():
            raise HTTPException(
                status_code=500,
                detail=f"Nurix signing private key not found at {DEFAULT_PRIV_KEY_PATH}",
            )
        priv = serialization.load_pem_private_key(DEFAULT_PRIV_KEY_PATH.read_bytes(), password=None)
    if not isinstance(priv, Ed25519PrivateKey):
        raise HTTPException(status_code=500, detail="Signing key is not an Ed25519 private key")
    return priv


def _hash_password(password: str, salt: str | None = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_hex.encode("utf-8"), 120_000)
    return f"{salt_hex}${dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, _ = stored.split("$", 1)
        return hmac.compare_digest(_hash_password(password, salt_hex), stored)
    except Exception:
        return False


@contextmanager
def get_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS customers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT,
                phone TEXT,
                business_name TEXT NOT NULL,
                business_id TEXT NOT NULL,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS customer_accounts (
                id TEXT PRIMARY KEY,
                customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS plans (
                id TEXT PRIMARY KEY,
                product_code TEXT NOT NULL DEFAULT 'STES',
                edition TEXT NOT NULL,
                name TEXT NOT NULL,
                price_ngn INTEGER NOT NULL,
                duration_days INTEGER NOT NULL DEFAULT 365,
                max_seats INTEGER NOT NULL DEFAULT 1,
                active INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS licences (
                id TEXT PRIMARY KEY,
                licence_code TEXT NOT NULL UNIQUE,
                customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                edition TEXT NOT NULL,
                max_seats INTEGER NOT NULL DEFAULT 3,
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                duration_days INTEGER NOT NULL DEFAULT 365,
                offline_days INTEGER NOT NULL DEFAULT 30,
                grace_days INTEGER NOT NULL DEFAULT 15,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS devices (
                id TEXT PRIMARY KEY,
                licence_id TEXT REFERENCES licences(id) ON DELETE SET NULL,
                customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                device_pubkey TEXT NOT NULL,
                fingerprint_hash TEXT DEFAULT '',
                hostname_label TEXT DEFAULT '',
                device_role TEXT NOT NULL DEFAULT 'STANDALONE',
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                sequence_num INTEGER NOT NULL DEFAULT 1,
                last_entitlement_id TEXT,
                activated_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY,
                customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                licence_id TEXT REFERENCES licences(id) ON DELETE SET NULL,
                edition TEXT NOT NULL DEFAULT 'PRO',
                amount_ngn INTEGER NOT NULL,
                reference TEXT NOT NULL,
                method TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
                status TEXT NOT NULL DEFAULT 'PENDING',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                confirmed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                action TEXT NOT NULL,
                actor TEXT NOT NULL,
                target_id TEXT,
                summary TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS enquiries (
                id TEXT PRIMARY KEY,
                service_division TEXT NOT NULL,
                full_name TEXT NOT NULL,
                organization TEXT DEFAULT '',
                email TEXT DEFAULT '',
                phone TEXT NOT NULL,
                location TEXT DEFAULT '',
                details_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'NEW',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ops_quotations (
                id TEXT PRIMARY KEY,
                quote_number TEXT NOT NULL UNIQUE,
                enquiry_id TEXT REFERENCES enquiries(id) ON DELETE SET NULL,
                customer_name TEXT NOT NULL,
                organization TEXT DEFAULT '',
                items_json TEXT NOT NULL,
                labour_ngn INTEGER NOT NULL DEFAULT 0,
                discount_ngn INTEGER NOT NULL DEFAULT 0,
                total_ngn INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'DRAFT',
                valid_until TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ops_projects (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                client_name TEXT NOT NULL,
                assigned_to TEXT DEFAULT '',
                scope TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'PLANNING',
                budget_ngn INTEGER NOT NULL DEFAULT 0,
                deposit_ngn INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ops_procurement (
                id TEXT PRIMARY KEY,
                project_id TEXT REFERENCES ops_projects(id) ON DELETE SET NULL,
                item_name TEXT NOT NULL,
                supplier TEXT DEFAULT '',
                quantity INTEGER NOT NULL DEFAULT 1,
                unit_cost_ngn INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'ORDERED',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ops_maintenance (
                id TEXT PRIMARY KEY,
                client_name TEXT NOT NULL,
                device_or_system TEXT NOT NULL,
                issue TEXT NOT NULL,
                assigned_technician TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'OPEN',
                created_at TEXT NOT NULL
            );
            """
        )
        # Seed default STES plans once
        existing_plans = conn.execute("SELECT COUNT(*) FROM plans").fetchone()[0]
        if existing_plans == 0:
            conn.executemany(
                "INSERT INTO plans (id, product_code, edition, name, price_ngn, duration_days, max_seats, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
                [
                    ("plan_stes_std", "STES", "STANDARD", "STES Standard (Single Terminal)", 75000, 365, 1),
                    ("plan_stes_pro", "STES", "PRO", "STES Pro (LAN Server + 3 Terminals)", 150000, 365, 3),
                    ("plan_stes_ent", "STES", "ENTERPRISE", "STES Enterprise (Up to 10 Terminals)", 320000, 365, 10),
                ],
            )


init_db()


def _log_audit(conn: sqlite3.Connection, action: str, actor: str, target_id: str | None, summary: str) -> None:
    conn.execute(
        "INSERT INTO audit_logs (id, action, actor, target_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (f"aud_{uuid.uuid4().hex[:14]}", action, actor, target_id, summary, datetime.now(UTC).isoformat()),
    )


def _issue_token(subject: str, role: str) -> str:
    exp = int((datetime.now(UTC) + timedelta(hours=12)).timestamp())
    payload = f"{role}:{subject}:{exp}".encode("utf-8")
    sig = hmac.new(TOKEN_SECRET, payload, hashlib.sha256).hexdigest()
    raw = f"{role}:{subject}:{exp}:{sig}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode_token(authorization: str | None, expected_role: str) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    try:
        decoded = base64.urlsafe_b64decode(token.encode("ascii")).decode("utf-8")
        role, subject, exp_str, sig = decoded.split(":", 3)
        if role != expected_role:
            raise ValueError("Role mismatch")
        expected = hmac.new(TOKEN_SECRET, f"{role}:{subject}:{exp_str}".encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            raise ValueError("Invalid signature")
        if int(exp_str) < int(datetime.now(UTC).timestamp()):
            raise ValueError("Token expired")
        return subject
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc


def _verify_admin_token(authorization: str | None = Header(default=None)) -> str:
    return _decode_token(authorization, "NURIX_ADMIN")


def _verify_customer_token(authorization: str | None = Header(default=None)) -> str:
    return _decode_token(authorization, "CUSTOMER")


def _verify_ops_token(authorization: str | None = Header(default=None)) -> str:
    return _decode_token(authorization, "NURIX_OPS")


def sign_entitlement_payload(
    *,
    customer_id: str,
    business_id: str,
    device_id: str,
    device_pubkey: str,
    device_role: str,
    edition: str,
    licence_id: str,
    days: int,
    offline_days: int,
    grace_days: int,
    sequence_num: int,
    subscription_status: str = "ACTIVE",
) -> dict[str, Any]:
    priv = _load_private_key()
    now = datetime.now(UTC)
    sub_exp = now + timedelta(days=days)
    off_exp = min(sub_exp, now + timedelta(days=offline_days))
    grace_exp = min(sub_exp + timedelta(days=grace_days), off_exp + timedelta(days=grace_days))

    entitlement = {
        "entitlement_id": f"ent_{uuid.uuid4().hex[:16]}",
        "licence_id": licence_id,
        "product_id": "STES",
        "customer_id": customer_id,
        "business_id": business_id,
        "device_id": device_id,
        "device_pubkey": device_pubkey,
        "edition": edition.upper(),
        "subscription_status": subscription_status,
        "issued_at": now.isoformat(),
        "subscription_expires_at": sub_exp.isoformat(),
        "offline_valid_until": off_exp.isoformat(),
        "offline_grace_until": grace_exp.isoformat(),
        "device_role": device_role.upper(),
        "features": EDITION_FEATURES.get(edition.upper(), EDITION_FEATURES["PRO"]),
        "sequence_num": sequence_num,
        "key_id": DEFAULT_KEY_ID,
        "issuer": "Nurix Solution",
    }
    sig = priv.sign(canonical_bytes(entitlement))
    return {
        "entitlement": entitlement,
        "signature": base64.b64encode(sig).decode("ascii"),
        "server_time": now.isoformat(),
    }


def _generate_licence_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    parts = ["".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(3)]
    return f"STES-{'-'.join(parts)}"


# ── Schemas ──────────────────────────────────────────────────────────────────


class AdminLoginIn(BaseModel):
    password: str


class CustomerRegisterIn(BaseModel):
    name: str = Field(..., min_length=2)
    business_name: str = Field(..., min_length=2)
    email: str = Field(..., min_length=4)
    phone: str | None = None
    password: str = Field(..., min_length=6)


class CustomerLoginIn(BaseModel):
    email: str
    password: str


class CustomerCreateIn(BaseModel):
    name: str = Field(..., min_length=2)
    business_name: str = Field(..., min_length=2)
    email: str | None = None
    phone: str | None = None
    notes: str = ""


class LicenceCreateIn(BaseModel):
    customer_id: str
    edition: str = "PRO"
    max_seats: int = Field(default=3, ge=1, le=100)
    duration_days: int = Field(default=365, ge=1, le=3650)
    offline_days: int = Field(default=30, ge=1, le=365)
    grace_days: int = Field(default=15, ge=0, le=90)


class OfflineSignIn(BaseModel):
    request_payload: dict[str, Any]
    customer_id: str | None = None
    business_name: str | None = None
    customer_name: str | None = None
    licence_id: str | None = None
    edition: str = "PRO"
    days: int = Field(default=365, ge=1, le=3650)
    offline_days: int = Field(default=30, ge=1, le=365)
    grace_days: int = Field(default=15, ge=0, le=90)


class CustomerOfflineSignIn(BaseModel):
    licence_id: str
    request_payload: dict[str, Any]


class PaymentSubmitIn(BaseModel):
    edition: str = "PRO"
    licence_id: str | None = None
    reference: str = Field(..., min_length=4)
    method: str = "BANK_TRANSFER"
    notes: str = ""


class PaystackInitIn(BaseModel):
    edition: str = "PRO"
    licence_id: str | None = None


class OnlineActivateDeviceIn(BaseModel):
    device_pubkey: str
    fingerprint_hash: str = ""
    hostname_label: str = ""
    device_role: str = "STANDALONE"


class OnlineActivateIn(BaseModel):
    product_code: str = "STES"
    licence_code: str
    device: OnlineActivateDeviceIn


class ValidateLicenceIn(BaseModel):
    licence_code: str


class EnquiryCreateIn(BaseModel):
    service_division: str = Field(..., min_length=2)
    full_name: str = Field(..., min_length=2)
    organization: str = ""
    email: str = ""
    phone: str = Field(..., min_length=5)
    location: str = ""
    details: dict[str, Any] = Field(default_factory=dict)


# ── Public & Auth Endpoints ──────────────────────────────────────────────────


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "Nurix Solutions Platform",
        "key_id": DEFAULT_KEY_ID,
        "key_loaded": bool(PRIV_KEY_PEM_ENV) or DEFAULT_PRIV_KEY_PATH.exists(),
    }


@app.get("/api/public/plans")
def public_plans() -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM plans WHERE active = 1 ORDER BY price_ngn ASC").fetchall()
        return [dict(r) for r in rows]


@app.post("/api/public/enquiries")
def submit_public_enquiry(body: EnquiryCreateIn) -> dict[str, Any]:
    eid = f"enq_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO enquiries (id, service_division, full_name, organization, email, phone, location, details_json, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?)
            """,
            (
                eid,
                body.service_division.strip(),
                body.full_name.strip(),
                body.organization.strip(),
                body.email.strip(),
                body.phone.strip(),
                body.location.strip(),
                json.dumps(body.details, ensure_ascii=False),
                now,
            ),
        )
        _log_audit(conn, "ENQUIRY_SUBMITTED", body.full_name.strip(), eid, f"{body.service_division} enquiry from {body.organization or body.full_name}")
        return {"id": eid, "status": "NEW", "created_at": now}


@app.get("/api/admin/enquiries")
def list_admin_enquiries(_: str = Depends(_verify_admin_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM enquiries ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]


@app.post("/api/admin/login")
def admin_login(body: AdminLoginIn) -> dict[str, str]:
    if not hmac.compare_digest(body.password, ADMIN_PASSWORD):
        raise HTTPException(status_code=401, detail="Invalid admin password")
    return {"token": _issue_token("nurix-admin", "NURIX_ADMIN"), "role": "NURIX_ADMIN"}


@app.post("/api/licensing/v1/auth/register")
def customer_register(body: CustomerRegisterIn) -> dict[str, Any]:
    email = body.email.strip().lower()
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        if conn.execute("SELECT 1 FROM customer_accounts WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        cid = f"cust_{uuid.uuid4().hex[:12]}"
        bid = f"biz_{uuid.uuid4().hex[:12]}"
        aid = f"acc_{uuid.uuid4().hex[:12]}"
        conn.execute(
            "INSERT INTO customers (id, name, email, phone, business_name, business_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (cid, body.name.strip(), email, body.phone, body.business_name.strip(), bid, now),
        )
        conn.execute(
            "INSERT INTO customer_accounts (id, customer_id, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
            (aid, cid, email, _hash_password(body.password), now),
        )
        _log_audit(conn, "CUSTOMER_REGISTERED", email, cid, f"Self-registered {body.business_name}")
    return {"token": _issue_token(cid, "CUSTOMER"), "role": "CUSTOMER", "customer_id": cid}


@app.post("/api/licensing/v1/auth/login")
def customer_login(body: CustomerLoginIn) -> dict[str, Any]:
    email = body.email.strip().lower()
    with get_db() as conn:
        acc = conn.execute("SELECT * FROM customer_accounts WHERE email = ?", (email,)).fetchone()
        if not acc or not _verify_password(body.password, acc["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        return {"token": _issue_token(acc["customer_id"], "CUSTOMER"), "role": "CUSTOMER", "customer_id": acc["customer_id"]}


# ── Customer Portal Endpoints (ROLE: CUSTOMER) ───────────────────────────────


@app.get("/api/portal/me")
def portal_me(customer_id: str = Depends(_verify_customer_token)) -> dict[str, Any]:
    with get_db() as conn:
        cust = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        licences = [
            dict(r)
            for r in conn.execute(
                """
                SELECT l.*, (SELECT COUNT(*) FROM devices d WHERE d.licence_id = l.id AND d.status = 'ACTIVE') AS used_seats
                FROM licences l WHERE l.customer_id = ? ORDER BY l.created_at DESC
                """,
                (customer_id,),
            ).fetchall()
        ]
        devices = [
            dict(r)
            for r in conn.execute(
                """
                SELECT d.*, l.licence_code FROM devices d
                LEFT JOIN licences l ON l.id = d.licence_id
                WHERE d.customer_id = ? ORDER BY d.last_seen_at DESC
                """,
                (customer_id,),
            ).fetchall()
        ]
        payments = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM payments WHERE customer_id = ? ORDER BY created_at DESC",
                (customer_id,),
            ).fetchall()
        ]
        return {"customer": dict(cust), "licences": licences, "devices": devices, "payments": payments}


@app.post("/api/portal/offline-sign")
def customer_offline_sign(body: CustomerOfflineSignIn, customer_id: str = Depends(_verify_customer_token)) -> dict[str, Any]:
    req = body.request_payload
    if "device_pubkey" not in req:
        raise HTTPException(status_code=400, detail="Invalid .stes-req payload: missing device_pubkey")
    now = datetime.now(UTC)
    with get_db() as conn:
        lic = conn.execute(
            "SELECT l.*, c.business_id FROM licences l JOIN customers c ON c.id = l.customer_id WHERE l.id = ? AND l.customer_id = ?",
            (body.licence_id, customer_id),
        ).fetchone()
        if not lic:
            raise HTTPException(status_code=404, detail="Licence not found for your account")
        if lic["status"] != "ACTIVE":
            raise HTTPException(status_code=403, detail=f"Licence is {lic['status']}")
        if datetime.fromisoformat(lic["expires_at"]) <= now:
            raise HTTPException(status_code=403, detail="Licence subscription has expired")

        existing = conn.execute(
            "SELECT * FROM devices WHERE licence_id = ? AND device_pubkey = ?",
            (lic["id"], req["device_pubkey"]),
        ).fetchone()
        if existing:
            device_id = existing["id"]
            seq = int(existing["sequence_num"]) + 1
        else:
            used_seats = conn.execute(
                "SELECT COUNT(*) FROM devices WHERE licence_id = ? AND status = 'ACTIVE'",
                (lic["id"],),
            ).fetchone()[0]
            if used_seats >= int(lic["max_seats"]):
                raise HTTPException(status_code=403, detail="All device seats for this licence are in use")
            device_id = req.get("device_id") or f"dev_{uuid.uuid4().hex[:16]}"
            seq = 1

        remaining_days = max(1, (datetime.fromisoformat(lic["expires_at"]) - now).days)
        signed = sign_entitlement_payload(
            customer_id=customer_id,
            business_id=lic["business_id"],
            device_id=device_id,
            device_pubkey=req["device_pubkey"],
            device_role=req.get("device_role", "STANDALONE"),
            edition=lic["edition"],
            licence_id=lic["id"],
            days=remaining_days,
            offline_days=int(lic["offline_days"]),
            grace_days=int(lic["grace_days"]),
            sequence_num=seq,
        )
        now_iso = now.isoformat()
        if existing:
            conn.execute(
                "UPDATE devices SET status = 'ACTIVE', sequence_num = ?, last_entitlement_id = ?, last_seen_at = ? WHERE id = ?",
                (seq, signed["entitlement"]["entitlement_id"], now_iso, device_id),
            )
        else:
            conn.execute(
                """
                INSERT INTO devices (id, licence_id, customer_id, device_pubkey, fingerprint_hash, hostname_label, device_role, status, sequence_num, last_entitlement_id, activated_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)
                """,
                (
                    device_id,
                    lic["id"],
                    customer_id,
                    req["device_pubkey"],
                    req.get("fingerprint_hash", ""),
                    req.get("hostname_label", ""),
                    req.get("device_role", "STANDALONE"),
                    seq,
                    signed["entitlement"]["entitlement_id"],
                    now_iso,
                    now_iso,
                ),
            )
        _log_audit(conn, "CUSTOMER_OFFLINE_ACTIVATION", customer_id, device_id, f"Customer generated .stes-lic for {lic['licence_code']}")
        return signed


@app.post("/api/portal/devices/{device_id}/deactivate")
def customer_deactivate_device(device_id: str, customer_id: str = Depends(_verify_customer_token)) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ? AND customer_id = ?", (device_id, customer_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Device not found")
        conn.execute("UPDATE devices SET status = 'DEACTIVATED' WHERE id = ?", (device_id,))
        _log_audit(conn, "CUSTOMER_DEVICE_DEACTIVATED", customer_id, device_id, f"Customer released seat {row['hostname_label'] or device_id}")
        return {"id": device_id, "status": "DEACTIVATED"}


def _fulfill_payment(conn: sqlite3.Connection, pay: sqlite3.Row, actor: str) -> dict[str, Any]:
    if pay["status"] == "CONFIRMED":
        return dict(pay)
    now = datetime.now(UTC)
    payment_id = pay["id"]
    conn.execute("UPDATE payments SET status = 'CONFIRMED', confirmed_at = ? WHERE id = ?", (now.isoformat(), payment_id))
    plan = conn.execute("SELECT * FROM plans WHERE edition = ?", (pay["edition"],)).fetchone()
    days = int(plan["duration_days"]) if plan else 365
    seats = int(plan["max_seats"]) if plan else 3

    if pay["licence_id"]:
        lic = conn.execute("SELECT * FROM licences WHERE id = ?", (pay["licence_id"],)).fetchone()
        if lic:
            base_dt = max(now, datetime.fromisoformat(lic["expires_at"]))
            new_exp = (base_dt + timedelta(days=days)).isoformat()
            conn.execute("UPDATE licences SET status = 'ACTIVE', expires_at = ? WHERE id = ?", (new_exp, lic["id"]))
    else:
        lid = f"lic_{uuid.uuid4().hex[:12]}"
        code = _generate_licence_code()
        exp = (now + timedelta(days=days)).isoformat()
        conn.execute(
            """
            INSERT INTO licences (id, licence_code, customer_id, edition, max_seats, status, duration_days, offline_days, grace_days, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, 30, 15, ?, ?)
            """,
            (lid, code, pay["customer_id"], pay["edition"], seats, days, exp, now.isoformat()),
        )
        conn.execute("UPDATE payments SET licence_id = ? WHERE id = ?", (lid, payment_id))

    _log_audit(conn, "PAYMENT_CONFIRMED", actor, payment_id, f"Confirmed NGN {pay['amount_ngn']:,} ({pay['reference']})")
    return dict(conn.execute("SELECT * FROM payments WHERE id = ?", (payment_id,)).fetchone())


@app.post("/api/portal/payments/submit")
def customer_submit_payment(body: PaymentSubmitIn, customer_id: str = Depends(_verify_customer_token)) -> dict[str, Any]:
    with get_db() as conn:
        plan = conn.execute("SELECT * FROM plans WHERE edition = ? AND active = 1", (body.edition.upper(),)).fetchone()
        amount = int(plan["price_ngn"]) if plan else 150000
        pid = f"pay_{uuid.uuid4().hex[:12]}"
        now = datetime.now(UTC).isoformat()
        conn.execute(
            """
            INSERT INTO payments (id, customer_id, licence_id, edition, amount_ngn, reference, method, status, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
            """,
            (pid, customer_id, body.licence_id, body.edition.upper(), amount, body.reference.strip(), body.method, body.notes, now),
        )
        _log_audit(conn, "PAYMENT_SUBMITTED", customer_id, pid, f"Submitted {body.method} ref {body.reference} (NGN {amount:,})")
        row = conn.execute("SELECT * FROM payments WHERE id = ?", (pid,)).fetchone()
        return dict(row)


@app.post("/api/portal/payments/paystack/initialize")
def paystack_initialize(body: PaystackInitIn, customer_id: str = Depends(_verify_customer_token)) -> dict[str, Any]:
    if not PAYSTACK_SECRET_KEY:
        raise HTTPException(
            status_code=503,
            detail="Paystack is not configured on this server yet. Use Bank Transfer or set PAYSTACK_SECRET_KEY.",
        )
    with get_db() as conn:
        cust = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
        if not cust or not cust["email"]:
            raise HTTPException(status_code=400, detail="Customer email is required for Paystack checkout")
        plan = conn.execute("SELECT * FROM plans WHERE edition = ? AND active = 1", (body.edition.upper(),)).fetchone()
        if not plan:
            raise HTTPException(status_code=404, detail="Selected plan not found")
        amount_ngn = int(plan["price_ngn"])
        ref = f"NRX-{uuid.uuid4().hex[:12].upper()}"
        pid = f"pay_{uuid.uuid4().hex[:12]}"
        now = datetime.now(UTC).isoformat()

        resp = httpx.post(
            "https://api.paystack.co/transaction/initialize",
            headers={"Authorization": f"Bearer {PAYSTACK_SECRET_KEY}", "Content-Type": "application/json"},
            json={
                "email": cust["email"],
                "amount": amount_ngn * 100,
                "currency": "NGN",
                "reference": ref,
                "callback_url": f"{PORTAL_PUBLIC_URL}/portal?paystack_ref={ref}",
                "metadata": {"customer_id": customer_id, "edition": body.edition.upper(), "licence_id": body.licence_id},
            },
            timeout=15.0,
        )
        data = resp.json()
        if resp.status_code >= 400 or not data.get("status"):
            raise HTTPException(status_code=502, detail=data.get("message") or "Paystack initialization failed")

        conn.execute(
            """
            INSERT INTO payments (id, customer_id, licence_id, edition, amount_ngn, reference, method, status, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'PAYSTACK', 'PENDING', 'Paystack checkout', ?)
            """,
            (pid, customer_id, body.licence_id, body.edition.upper(), amount_ngn, ref, now),
        )
        _log_audit(conn, "PAYSTACK_INIT", customer_id, pid, f"Initialized Paystack checkout {ref} (NGN {amount_ngn:,})")
        return {"authorization_url": data["data"]["authorization_url"], "reference": ref, "payment_id": pid}


@app.post("/api/portal/payments/paystack/verify/{reference}")
def paystack_verify(reference: str, customer_id: str = Depends(_verify_customer_token)) -> dict[str, Any]:
    if not PAYSTACK_SECRET_KEY:
        raise HTTPException(status_code=503, detail="Paystack is not configured on this server")
    with get_db() as conn:
        pay = conn.execute(
            "SELECT * FROM payments WHERE reference = ? AND customer_id = ?",
            (reference.strip(), customer_id),
        ).fetchone()
        if not pay:
            raise HTTPException(status_code=404, detail="Payment reference not found")
        if pay["status"] == "CONFIRMED":
            return dict(pay)

        resp = httpx.get(
            f"https://api.paystack.co/transaction/verify/{reference.strip()}",
            headers={"Authorization": f"Bearer {PAYSTACK_SECRET_KEY}"},
            timeout=15.0,
        )
        data = resp.json()
        tx = data.get("data") or {}
        if resp.status_code >= 400 or not data.get("status") or tx.get("status") != "success":
            raise HTTPException(status_code=400, detail="Paystack transaction has not succeeded yet")
        if tx.get("currency") != "NGN" or int(tx.get("amount", 0)) < int(pay["amount_ngn"]) * 100:
            raise HTTPException(status_code=400, detail="Verified amount or currency does not match invoice")
        return _fulfill_payment(conn, pay, "paystack-verify")


@app.post("/api/payments/webhook/paystack")
async def paystack_webhook(request: Request, x_paystack_signature: str | None = Header(default=None)) -> dict[str, str]:
    if not PAYSTACK_SECRET_KEY:
        raise HTTPException(status_code=503, detail="Paystack webhook not configured")
    raw_body = await request.body()
    expected = hmac.new(PAYSTACK_SECRET_KEY.encode("utf-8"), raw_body, hashlib.sha512).hexdigest()
    if not x_paystack_signature or not hmac.compare_digest(x_paystack_signature, expected):
        raise HTTPException(status_code=401, detail="Invalid Paystack signature")

    event = json.loads(raw_body.decode("utf-8"))
    if event.get("event") != "charge.success":
        return {"status": "ignored"}

    tx = event.get("data") or {}
    ref = str(tx.get("reference") or "").strip()
    if not ref:
        return {"status": "ignored"}

    with get_db() as conn:
        pay = conn.execute("SELECT * FROM payments WHERE reference = ?", (ref,)).fetchone()
        if not pay:
            return {"status": "not_found"}
        if tx.get("currency") == "NGN" and int(tx.get("amount", 0)) >= int(pay["amount_ngn"]) * 100:
            _fulfill_payment(conn, pay, "paystack-webhook")
    return {"status": "ok"}


# ── Admin Endpoints (ROLE: NURIX_ADMIN) ──────────────────────────────────────


@app.get("/api/admin/overview")
def admin_overview(_: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_db() as conn:
        customers = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
        licences_active = conn.execute("SELECT COUNT(*) FROM licences WHERE status = 'ACTIVE'").fetchone()[0]
        licences_total = conn.execute("SELECT COUNT(*) FROM licences").fetchone()[0]
        devices_active = conn.execute("SELECT COUNT(*) FROM devices WHERE status = 'ACTIVE'").fetchone()[0]
        pending_payments = conn.execute("SELECT COUNT(*) FROM payments WHERE status = 'PENDING'").fetchone()[0]
        recent_logs = [
            dict(r)
            for r in conn.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 25").fetchall()
        ]
    return {
        "customers": customers,
        "licences_active": licences_active,
        "licences_total": licences_total,
        "devices_active": devices_active,
        "pending_payments": pending_payments,
        "key_id": DEFAULT_KEY_ID,
        "key_ready": bool(PRIV_KEY_PEM_ENV) or DEFAULT_PRIV_KEY_PATH.exists(),
        "recent_logs": recent_logs,
    }


@app.get("/api/admin/customers")
def list_customers(_: str = Depends(_verify_admin_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM customers ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]


@app.post("/api/admin/customers")
def create_customer(body: CustomerCreateIn, actor: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    cid = f"cust_{uuid.uuid4().hex[:12]}"
    bid = f"biz_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        conn.execute(
            "INSERT INTO customers (id, name, email, phone, business_name, business_id, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (cid, body.name.strip(), body.email, body.phone, body.business_name.strip(), bid, body.notes, now),
        )
        _log_audit(conn, "CUSTOMER_CREATED", actor, cid, f"Created customer {body.name} ({body.business_name})")
        row = conn.execute("SELECT * FROM customers WHERE id = ?", (cid,)).fetchone()
        return dict(row)


@app.get("/api/admin/licences")
def list_licences(_: str = Depends(_verify_admin_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT l.*, c.name AS customer_name, c.business_name,
                   (SELECT COUNT(*) FROM devices d WHERE d.licence_id = l.id AND d.status = 'ACTIVE') AS used_seats
            FROM licences l
            JOIN customers c ON c.id = l.customer_id
            ORDER BY l.created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/admin/licences")
def create_licence(body: LicenceCreateIn, actor: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    lid = f"lic_{uuid.uuid4().hex[:12]}"
    code = _generate_licence_code()
    now = datetime.now(UTC)
    exp = (now + timedelta(days=body.duration_days)).isoformat()
    with get_db() as conn:
        cust = conn.execute("SELECT * FROM customers WHERE id = ?", (body.customer_id,)).fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        conn.execute(
            """
            INSERT INTO licences (id, licence_code, customer_id, edition, max_seats, status, duration_days, offline_days, grace_days, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?)
            """,
            (lid, code, body.customer_id, body.edition.upper(), body.max_seats, body.duration_days, body.offline_days, body.grace_days, exp, now.isoformat()),
        )
        _log_audit(conn, "LICENCE_ISSUED", actor, lid, f"Issued {body.edition.upper()} licence {code} for {cust['business_name']}")
        row = conn.execute("SELECT * FROM licences WHERE id = ?", (lid,)).fetchone()
        return dict(row)


@app.post("/api/admin/licences/{licence_id}/status")
def update_licence_status(licence_id: str, status: str, actor: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    allowed = {"ACTIVE", "SUSPENDED", "REVOKED"}
    normalized = status.upper()
    if normalized not in allowed:
        raise HTTPException(status_code=400, detail=f"Status must be one of {sorted(allowed)}")
    with get_db() as conn:
        row = conn.execute("SELECT * FROM licences WHERE id = ?", (licence_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Licence not found")
        conn.execute("UPDATE licences SET status = ? WHERE id = ?", (normalized, licence_id))
        _log_audit(conn, f"LICENCE_{normalized}", actor, licence_id, f"Updated licence {row['licence_code']} to {normalized}")
        return {"id": licence_id, "status": normalized}


@app.get("/api/admin/devices")
def list_devices(_: str = Depends(_verify_admin_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT d.*, c.name AS customer_name, c.business_name, l.licence_code
            FROM devices d
            JOIN customers c ON c.id = d.customer_id
            LEFT JOIN licences l ON l.id = d.licence_id
            ORDER BY d.last_seen_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/admin/devices/{device_id}/deactivate")
def deactivate_device(device_id: str, actor: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Device not found")
        conn.execute("UPDATE devices SET status = 'DEACTIVATED' WHERE id = ?", (device_id,))
        _log_audit(conn, "DEVICE_DEACTIVATED", actor, device_id, f"Deactivated device {row['hostname_label'] or device_id}")
        return {"id": device_id, "status": "DEACTIVATED"}


@app.get("/api/admin/payments")
def list_payments(_: str = Depends(_verify_admin_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT p.*, c.name AS customer_name, c.business_name
            FROM payments p
            JOIN customers c ON c.id = p.customer_id
            ORDER BY p.created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/admin/payments/{payment_id}/confirm")
def confirm_payment(payment_id: str, actor: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_db() as conn:
        pay = conn.execute("SELECT * FROM payments WHERE id = ?", (payment_id,)).fetchone()
        if not pay:
            raise HTTPException(status_code=404, detail="Payment not found")
        return _fulfill_payment(conn, pay, actor)


@app.post("/api/admin/offline-sign")
def admin_offline_sign(body: OfflineSignIn, actor: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    req = body.request_payload
    if "device_pubkey" not in req:
        raise HTTPException(status_code=400, detail="Invalid .stes-req payload: missing device_pubkey")

    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        if body.customer_id:
            cust = conn.execute("SELECT * FROM customers WHERE id = ?", (body.customer_id,)).fetchone()
            if not cust:
                raise HTTPException(status_code=404, detail="Customer not found")
            customer_id = cust["id"]
            business_id = cust["business_id"]
        else:
            customer_id = f"cust_{uuid.uuid4().hex[:12]}"
            business_id = f"biz_{uuid.uuid4().hex[:12]}"
            cname = (body.customer_name or req.get("hostname_label") or "Walk-in Customer").strip()
            bname = (body.business_name or req.get("hostname_label") or "Customer Business").strip()
            conn.execute(
                "INSERT INTO customers (id, name, business_name, business_id, created_at) VALUES (?, ?, ?, ?, ?)",
                (customer_id, cname, bname, business_id, now),
            )

        licence_id = body.licence_id
        if not licence_id:
            licence_id = f"lic_{uuid.uuid4().hex[:12]}"
            code = _generate_licence_code()
            exp = (datetime.now(UTC) + timedelta(days=body.days)).isoformat()
            conn.execute(
                """
                INSERT INTO licences (id, licence_code, customer_id, edition, max_seats, status, duration_days, offline_days, grace_days, expires_at, created_at)
                VALUES (?, ?, ?, ?, 1, 'ACTIVE', ?, ?, ?, ?, ?)
                """,
                (licence_id, code, customer_id, body.edition.upper(), body.days, body.offline_days, body.grace_days, exp, now),
            )

        existing_dev = conn.execute(
            "SELECT * FROM devices WHERE device_pubkey = ? AND customer_id = ?",
            (req["device_pubkey"], customer_id),
        ).fetchone()
        if existing_dev:
            device_id = existing_dev["id"]
            seq = int(existing_dev["sequence_num"]) + 1
        else:
            device_id = req.get("device_id") or f"dev_{uuid.uuid4().hex[:16]}"
            seq = 1

        signed = sign_entitlement_payload(
            customer_id=customer_id,
            business_id=business_id,
            device_id=device_id,
            device_pubkey=req["device_pubkey"],
            device_role=req.get("device_role", "STANDALONE"),
            edition=body.edition,
            licence_id=licence_id,
            days=body.days,
            offline_days=body.offline_days,
            grace_days=body.grace_days,
            sequence_num=seq,
        )

        if existing_dev:
            conn.execute(
                "UPDATE devices SET sequence_num = ?, last_entitlement_id = ?, last_seen_at = ?, status = 'ACTIVE', licence_id = ? WHERE id = ?",
                (seq, signed["entitlement"]["entitlement_id"], now, licence_id, device_id),
            )
        else:
            conn.execute(
                """
                INSERT INTO devices (id, licence_id, customer_id, device_pubkey, fingerprint_hash, hostname_label, device_role, status, sequence_num, last_entitlement_id, activated_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)
                """,
                (
                    device_id,
                    licence_id,
                    customer_id,
                    req["device_pubkey"],
                    req.get("fingerprint_hash", ""),
                    req.get("hostname_label", ""),
                    req.get("device_role", "STANDALONE"),
                    seq,
                    signed["entitlement"]["entitlement_id"],
                    now,
                    now,
                ),
            )

        _log_audit(conn, "OFFLINE_LIC_SIGNED", actor, device_id, f"Signed .stes-lic ({body.edition.upper()}, {body.days}d) for {req.get('hostname_label') or device_id}")
        return signed


# ── Public / Device Licensing API v1 ─────────────────────────────────────────


@app.post("/api/licensing/v1/licences/validate")
def validate_licence(body: ValidateLicenceIn) -> dict[str, Any]:
    with get_db() as conn:
        lic = conn.execute(
            """
            SELECT l.*, c.business_name,
                   (SELECT COUNT(*) FROM devices d WHERE d.licence_id = l.id AND d.status = 'ACTIVE') AS used_seats
            FROM licences l
            JOIN customers c ON c.id = l.customer_id
            WHERE l.licence_code = ?
            """,
            (body.licence_code.strip().upper(),),
        ).fetchone()
        if not lic:
            raise HTTPException(status_code=404, detail="Licence code not found")
        return {
            "licence_code": lic["licence_code"],
            "status": lic["status"],
            "edition": lic["edition"],
            "business_name": lic["business_name"],
            "max_seats": lic["max_seats"],
            "used_seats": lic["used_seats"],
            "remaining_seats": max(0, lic["max_seats"] - lic["used_seats"]),
            "expires_at": lic["expires_at"],
        }


@app.post("/api/licensing/v1/activations")
def online_activate(body: OnlineActivateIn) -> dict[str, Any]:
    code = body.licence_code.strip().upper()
    now = datetime.now(UTC)
    with get_db() as conn:
        lic = conn.execute(
            """
            SELECT l.*, c.business_id, c.name AS customer_name, c.business_name
            FROM licences l
            JOIN customers c ON c.id = l.customer_id
            WHERE l.licence_code = ?
            """,
            (code,),
        ).fetchone()
        if not lic:
            raise HTTPException(status_code=404, detail="Invalid licence code")
        if lic["status"] != "ACTIVE":
            raise HTTPException(status_code=403, detail=f"Licence is {lic['status']}")
        if datetime.fromisoformat(lic["expires_at"]) <= now:
            raise HTTPException(status_code=403, detail="Licence subscription has expired")

        existing = conn.execute(
            "SELECT * FROM devices WHERE licence_id = ? AND device_pubkey = ?",
            (lic["id"], body.device.device_pubkey),
        ).fetchone()

        if existing:
            device_id = existing["id"]
            seq = int(existing["sequence_num"]) + 1
        else:
            used_seats = conn.execute(
                "SELECT COUNT(*) FROM devices WHERE licence_id = ? AND status = 'ACTIVE'",
                (lic["id"],),
            ).fetchone()[0]
            if used_seats >= int(lic["max_seats"]):
                raise HTTPException(status_code=403, detail="All device seats for this licence are in use")
            device_id = f"dev_{uuid.uuid4().hex[:16]}"
            seq = 1

        remaining_days = max(1, (datetime.fromisoformat(lic["expires_at"]) - now).days)
        signed = sign_entitlement_payload(
            customer_id=lic["customer_id"],
            business_id=lic["business_id"],
            device_id=device_id,
            device_pubkey=body.device.device_pubkey,
            device_role=body.device.device_role,
            edition=lic["edition"],
            licence_id=lic["id"],
            days=remaining_days,
            offline_days=int(lic["offline_days"]),
            grace_days=int(lic["grace_days"]),
            sequence_num=seq,
        )

        now_iso = now.isoformat()
        if existing:
            conn.execute(
                """
                UPDATE devices
                SET status = 'ACTIVE', sequence_num = ?, last_entitlement_id = ?, last_seen_at = ?,
                    hostname_label = ?, fingerprint_hash = ?, device_role = ?
                WHERE id = ?
                """,
                (seq, signed["entitlement"]["entitlement_id"], now_iso, body.device.hostname_label, body.device.fingerprint_hash, body.device.device_role.upper(), device_id),
            )
        else:
            conn.execute(
                """
                INSERT INTO devices (id, licence_id, customer_id, device_pubkey, fingerprint_hash, hostname_label, device_role, status, sequence_num, last_entitlement_id, activated_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)
                """,
                (device_id, lic["id"], lic["customer_id"], body.device.device_pubkey, body.device.fingerprint_hash, body.device.hostname_label, body.device.device_role.upper(), seq, signed["entitlement"]["entitlement_id"], now_iso, now_iso),
            )

        _log_audit(conn, "ONLINE_ACTIVATION", "device", device_id, f"Activated {body.device.hostname_label or device_id} on licence {code}")
        return signed


# ── Static Website, Customer Portal & Admin Portal Routes ────────────────────

STATIC_DIR = BASE_DIR / "static"
if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def _serve_page(filename: str) -> FileResponse:
    path = STATIC_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"{filename} not found")
    return FileResponse(path)


@app.get("/", response_class=HTMLResponse)
@app.get("/index.html", response_class=HTMLResponse)
def serve_website() -> FileResponse:
    return _serve_page("index.html")


@app.get("/portal", response_class=HTMLResponse)
@app.get("/portal.html", response_class=HTMLResponse)
def serve_customer_portal() -> FileResponse:
    return _serve_page("portal.html")


@app.get("/admin", response_class=HTMLResponse)
@app.get("/admin.html", response_class=HTMLResponse)
def serve_admin_portal() -> FileResponse:
    return _serve_page("admin.html")


@app.get("/config.js")
def serve_config_js() -> FileResponse:
    return _serve_page("config.js")


@app.get("/ops", response_class=HTMLResponse)
@app.get("/ops.html", response_class=HTMLResponse)
def serve_ops_dashboard() -> FileResponse:
    return _serve_page("ops.html")


# ── Private Nurix Operations Dashboard API (/api/ops/*) ──────────────────────


class OpsLoginIn(BaseModel):
    password: str
    staff_name: str = "Operations Admin"


class OpsQuotationCreateIn(BaseModel):
    enquiry_id: str | None = None
    customer_name: str = Field(..., min_length=2)
    organization: str = ""
    items: list[dict[str, Any]] = Field(default_factory=list)
    labour_ngn: int = 0
    discount_ngn: int = 0
    valid_until: str = ""


class OpsProjectCreateIn(BaseModel):
    title: str = Field(..., min_length=2)
    client_name: str = Field(..., min_length=2)
    assigned_to: str = ""
    scope: str = ""
    budget_ngn: int = 0
    deposit_ngn: int = 0


class OpsProcurementCreateIn(BaseModel):
    project_id: str | None = None
    item_name: str = Field(..., min_length=2)
    supplier: str = ""
    quantity: int = Field(default=1, ge=1)
    unit_cost_ngn: int = 0


class OpsMaintenanceCreateIn(BaseModel):
    client_name: str = Field(..., min_length=2)
    device_or_system: str = Field(..., min_length=2)
    issue: str = Field(..., min_length=2)
    assigned_technician: str = ""


@app.post("/api/ops/login")
def ops_login(body: OpsLoginIn) -> dict[str, str]:
    if not hmac.compare_digest(body.password, OPS_PASSWORD):
        raise HTTPException(status_code=401, detail="Invalid operations password")
    return {"token": _issue_token(body.staff_name.strip() or "ops-admin", "NURIX_OPS"), "role": "NURIX_OPS"}


@app.get("/api/ops/overview")
def ops_overview(_: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    with get_db() as conn:
        new_enquiries = conn.execute("SELECT COUNT(*) FROM enquiries WHERE status = 'NEW'").fetchone()[0]
        pending_quotes = conn.execute("SELECT COUNT(*) FROM ops_quotations WHERE status IN ('DRAFT', 'SENT')").fetchone()[0]
        accepted_quotes = conn.execute("SELECT COUNT(*) FROM ops_quotations WHERE status = 'ACCEPTED'").fetchone()[0]
        active_projects = conn.execute("SELECT COUNT(*) FROM ops_projects WHERE status IN ('PLANNING', 'IN_PROGRESS')").fetchone()[0]
        completed_projects = conn.execute("SELECT COUNT(*) FROM ops_projects WHERE status = 'COMPLETED'").fetchone()[0]
        open_maintenance = conn.execute("SELECT COUNT(*) FROM ops_maintenance WHERE status IN ('OPEN', 'IN_PROGRESS')").fetchone()[0]
    return {
        "new_enquiries": new_enquiries,
        "pending_quotes": pending_quotes,
        "accepted_quotes": accepted_quotes,
        "active_projects": active_projects,
        "completed_projects": completed_projects,
        "open_maintenance": open_maintenance,
    }


@app.get("/api/ops/enquiries")
def ops_list_enquiries(_: str = Depends(_verify_ops_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM enquiries ORDER BY created_at DESC").fetchall()]


@app.post("/api/ops/enquiries/{enquiry_id}/status")
def ops_update_enquiry_status(enquiry_id: str, status: str, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Enquiry not found")
        conn.execute("UPDATE enquiries SET status = ? WHERE id = ?", (status.upper(), enquiry_id))
        _log_audit(conn, "OPS_ENQUIRY_STATUS", actor, enquiry_id, f"Enquiry set to {status.upper()}")
        return {"id": enquiry_id, "status": status.upper()}


@app.get("/api/ops/quotations")
def ops_list_quotations(_: str = Depends(_verify_ops_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM ops_quotations ORDER BY created_at DESC").fetchall()]


@app.post("/api/ops/quotations")
def ops_create_quotation(body: OpsQuotationCreateIn, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    qid = f"qt_{uuid.uuid4().hex[:12]}"
    qnum = f"NRX-QT-{uuid.uuid4().hex[:6].upper()}"
    items_total = sum(int(i.get("qty", 1)) * int(i.get("unit_price", 0)) for i in body.items)
    total = max(0, items_total + body.labour_ngn - body.discount_ngn)
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO ops_quotations (id, quote_number, enquiry_id, customer_name, organization, items_json, labour_ngn, discount_ngn, total_ngn, status, valid_until, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?)
            """,
            (qid, qnum, body.enquiry_id, body.customer_name.strip(), body.organization.strip(), json.dumps(body.items), body.labour_ngn, body.discount_ngn, total, body.valid_until, now),
        )
        if body.enquiry_id:
            conn.execute("UPDATE enquiries SET status = 'QUOTED' WHERE id = ?", (body.enquiry_id,))
        _log_audit(conn, "OPS_QUOTATION_CREATED", actor, qid, f"Created {qnum} (NGN {total:,})")
        return dict(conn.execute("SELECT * FROM ops_quotations WHERE id = ?", (qid,)).fetchone())


@app.post("/api/ops/quotations/{quote_id}/status")
def ops_update_quotation_status(quote_id: str, status: str, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM ops_quotations WHERE id = ?", (quote_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Quotation not found")
        conn.execute("UPDATE ops_quotations SET status = ? WHERE id = ?", (status.upper(), quote_id))
        _log_audit(conn, "OPS_QUOTATION_STATUS", actor, quote_id, f"Quotation set to {status.upper()}")
        return {"id": quote_id, "status": status.upper()}


@app.get("/api/ops/projects")
def ops_list_projects(_: str = Depends(_verify_ops_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM ops_projects ORDER BY created_at DESC").fetchall()]


@app.post("/api/ops/projects")
def ops_create_project(body: OpsProjectCreateIn, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    pid = f"prj_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO ops_projects (id, title, client_name, assigned_to, scope, status, budget_ngn, deposit_ngn, created_at)
            VALUES (?, ?, ?, ?, ?, 'PLANNING', ?, ?, ?)
            """,
            (pid, body.title.strip(), body.client_name.strip(), body.assigned_to.strip(), body.scope.strip(), body.budget_ngn, body.deposit_ngn, now),
        )
        _log_audit(conn, "OPS_PROJECT_CREATED", actor, pid, f"Created project {body.title}")
        return dict(conn.execute("SELECT * FROM ops_projects WHERE id = ?", (pid,)).fetchone())


@app.post("/api/ops/projects/{project_id}/status")
def ops_update_project_status(project_id: str, status: str, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    with get_db() as conn:
        if not conn.execute("SELECT 1 FROM ops_projects WHERE id = ?", (project_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Project not found")
        conn.execute("UPDATE ops_projects SET status = ? WHERE id = ?", (status.upper(), project_id))
        _log_audit(conn, "OPS_PROJECT_STATUS", actor, project_id, f"Project set to {status.upper()}")
        return {"id": project_id, "status": status.upper()}


@app.get("/api/ops/procurement")
def ops_list_procurement(_: str = Depends(_verify_ops_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM ops_procurement ORDER BY created_at DESC").fetchall()]


@app.post("/api/ops/procurement")
def ops_create_procurement(body: OpsProcurementCreateIn, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    prid = f"po_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO ops_procurement (id, project_id, item_name, supplier, quantity, unit_cost_ngn, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'ORDERED', ?)
            """,
            (prid, body.project_id, body.item_name.strip(), body.supplier.strip(), body.quantity, body.unit_cost_ngn, now),
        )
        _log_audit(conn, "OPS_PROCUREMENT_CREATED", actor, prid, f"PO {body.quantity}x {body.item_name}")
        return dict(conn.execute("SELECT * FROM ops_procurement WHERE id = ?", (prid,)).fetchone())


@app.get("/api/ops/maintenance")
def ops_list_maintenance(_: str = Depends(_verify_ops_token)) -> list[dict[str, Any]]:
    with get_db() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM ops_maintenance ORDER BY created_at DESC").fetchall()]


@app.post("/api/ops/maintenance")
def ops_create_maintenance(body: OpsMaintenanceCreateIn, actor: str = Depends(_verify_ops_token)) -> dict[str, Any]:
    mid = f"mnt_{uuid.uuid4().hex[:12]}"
    now = datetime.now(UTC).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO ops_maintenance (id, client_name, device_or_system, issue, assigned_technician, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'OPEN', ?)
            """,
            (mid, body.client_name.strip(), body.device_or_system.strip(), body.issue.strip(), body.assigned_technician.strip(), now),
        )
        _log_audit(conn, "OPS_MAINTENANCE_CREATED", actor, mid, f"Ticket for {body.client_name}: {body.device_or_system}")
        return dict(conn.execute("SELECT * FROM ops_maintenance WHERE id = ?", (mid,)).fetchone())

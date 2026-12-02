import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.core.auth import require_role, require_terminal_auth
from app.core.config import DeploymentMode, get_settings
from app.core.deployment import load_deployment
from app.database.session import get_db
from app.models.app_metadata import AppMetadata
from app.models.auth import User, UserRole

router = APIRouter(tags=["system"])


class SystemStatusResponse(BaseModel):
    application: str
    version: str
    deployment_mode: str
    database: str
    database_engine: str
    database_version: str
    configuration_valid: bool
    connection_status: str
    checked_at: datetime


class BackupEntry(BaseModel):
    filename: str
    size_bytes: int
    created_at: str


class RestoreRequest(BaseModel):
    filename: str


class BusinessProfilePayload(BaseModel):
    shopName: str = "STES SMART TRADE ENTERPRISE"
    shopAddress: str = "Shop 14, Commercial District, Main Market"
    shopPhone: str = "+234 800 000 0000"
    email: str = "contact@smarttrade.ng"
    taxNumber: str = "RC-1849204"
    receiptHeaderNote: str = "*** OFFICIAL SALES RECEIPT ***"
    receiptFooterNote: str = "Thank you for your patronage!"


PROFILE_KEYS = {
    "shopName": "profile.shopName",
    "shopAddress": "profile.shopAddress",
    "shopPhone": "profile.shopPhone",
    "email": "profile.email",
    "taxNumber": "profile.taxNumber",
    "receiptHeaderNote": "profile.receiptHeaderNote",
    "receiptFooterNote": "profile.receiptFooterNote",
}


def _resolve_sqlite_path() -> Path:
    url = get_settings().database_url
    if not url.startswith("sqlite:///"):
        raise HTTPException(status_code=400, detail="Backup/restore is only supported for SQLite databases.")
    raw = url.replace("sqlite:///", "", 1)
    return Path(raw).resolve()


def _backups_dir(db_path: Path) -> Path:
    folder = db_path.parent / "backups"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def _sqlite_online_backup(src_path: Path, dst_path: Path) -> None:
    src = sqlite3.connect(str(src_path))
    dst = sqlite3.connect(str(dst_path))
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()


@router.get("/system/status", response_model=SystemStatusResponse)
def system_status() -> SystemStatusResponse:
    configuration = load_deployment()
    if configuration.mode is DeploymentMode.CLIENT:
        return SystemStatusResponse(
            application=get_settings().app_name,
            version="0.1.0",
            deployment_mode=configuration.mode,
            database="not-opened-on-client",
            database_engine="Server API",
            database_version="not-applicable",
            configuration_valid=True,
            connection_status="configured-client",
            checked_at=datetime.now(UTC),
        )
    engine = create_engine(get_settings().database_url)
    with engine.connect() as connection:
        database_version = connection.execute(text("SELECT sqlite_version()")).scalar_one()
    return SystemStatusResponse(
        application=get_settings().app_name,
        version="0.1.0",
        deployment_mode=configuration.mode,
        database="connected",
        database_engine="SQLite",
        database_version=database_version,
        configuration_valid=configuration.configured,
        connection_status="local-owner",
        checked_at=datetime.now(UTC),
    )


@router.get("/system/backups", response_model=list[BackupEntry])
def list_backups(
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER)),
) -> list[BackupEntry]:
    db_path = _resolve_sqlite_path()
    folder = _backups_dir(db_path)
    entries = []
    for p in sorted(folder.glob("*.db"), key=lambda x: x.stat().st_mtime, reverse=True):
        stat = p.stat()
        entries.append(
            BackupEntry(
                filename=p.name,
                size_bytes=stat.st_size,
                created_at=datetime.fromtimestamp(stat.st_mtime, UTC).isoformat(),
            )
        )
    return entries


@router.post("/system/backups", response_model=BackupEntry, status_code=201)
def create_backup(
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER)),
) -> BackupEntry:
    db_path = _resolve_sqlite_path()
    if not db_path.exists():
        raise HTTPException(status_code=404, detail="Database file not found.")
    folder = _backups_dir(db_path)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    filename = f"stes-backup-{stamp}.db"
    target = folder / filename
    _sqlite_online_backup(db_path, target)
    stat = target.stat()
    return BackupEntry(
        filename=filename,
        size_bytes=stat.st_size,
        created_at=datetime.fromtimestamp(stat.st_mtime, UTC).isoformat(),
    )


@router.get("/system/backups/{filename}/download")
def download_backup(
    filename: str,
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER)),
) -> FileResponse:
    safe_name = Path(filename).name
    if safe_name != filename or not safe_name.endswith(".db"):
        raise HTTPException(status_code=400, detail="Invalid backup filename.")
    target = _backups_dir(_resolve_sqlite_path()) / safe_name
    if not target.exists():
        raise HTTPException(status_code=404, detail="Backup file not found.")
    return FileResponse(
        path=str(target),
        media_type="application/octet-stream",
        filename=safe_name,
    )


@router.post("/system/backups/restore")
def restore_backup(
    payload: RestoreRequest,
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER)),
) -> dict[str, str]:
    safe_name = Path(payload.filename).name
    if safe_name != payload.filename or not safe_name.endswith(".db"):
        raise HTTPException(status_code=400, detail="Invalid backup filename.")
    db_path = _resolve_sqlite_path()
    folder = _backups_dir(db_path)
    source = folder / safe_name
    if not source.exists():
        raise HTTPException(status_code=404, detail="Backup file not found.")

    # Save an automatic pre-restore safety snapshot before overwriting
    safety_name = f"pre-restore-{datetime.now(UTC).strftime('%Y%m%d-%H%M%S')}.db"
    if db_path.exists():
        _sqlite_online_backup(db_path, folder / safety_name)

    _sqlite_online_backup(source, db_path)
    return {
        "status": "restored",
        "restored_from": safe_name,
        "safety_backup": safety_name,
    }


@router.get("/system/business-profile", response_model=BusinessProfilePayload)
def get_business_profile(
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> BusinessProfilePayload:
    defaults = BusinessProfilePayload().model_dump()
    rows = {r.key: r.value for r in db.query(AppMetadata).filter(AppMetadata.key.in_(PROFILE_KEYS.values())).all()}
    for field, meta_key in PROFILE_KEYS.items():
        if meta_key in rows:
            defaults[field] = rows[meta_key]
    return BusinessProfilePayload(**defaults)


@router.put("/system/business-profile", response_model=BusinessProfilePayload)
def update_business_profile(
    payload: BusinessProfilePayload,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
    _user: User = Depends(require_role(UserRole.OWNER, UserRole.MANAGER)),
) -> BusinessProfilePayload:
    data = payload.model_dump()
    for field, meta_key in PROFILE_KEYS.items():
        val = str(data.get(field) or "")[:500]
        existing = db.get(AppMetadata, meta_key)
        if existing:
            existing.value = val
        else:
            db.add(AppMetadata(key=meta_key, value=val))
    db.commit()
    return payload

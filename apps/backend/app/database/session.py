from collections.abc import Generator
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import DeploymentMode, get_settings
from app.core.deployment import load_deployment


def _ensure_sqlite_parent(database_url: str) -> None:
    """Create the local data directory before SQLite opens its database file."""
    if database_url.startswith("sqlite:///") and not database_url.endswith(":memory:"):
        database_path = database_url.removeprefix("sqlite:///")
        Path(database_path).parent.mkdir(parents=True, exist_ok=True)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    if load_deployment().mode is DeploymentMode.CLIENT:
        raise HTTPException(
            status_code=403,
            detail="Client terminals do not open a local business database.",
        )
    database_url = get_settings().database_url
    _ensure_sqlite_parent(database_url)
    engine = create_engine(
        database_url,
        connect_args={"check_same_thread": False} if database_url.startswith("sqlite") else {},
    )
    if database_url.startswith("sqlite") and not database_url.endswith(":memory:"):

        @event.listens_for(engine, "connect")
        def _configure_sqlite(dbapi_conn, _connection_record) -> None:
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    db = sessionmaker(bind=engine, autoflush=False, autocommit=False)()
    try:
        yield db
    finally:
        db.close()

"""Pytest bootstrap that protects the developer database."""
from __future__ import annotations
import os
import tempfile
from pathlib import Path


def pytest_sessionstart() -> None:
    """Configure a fresh, migrated SQLite database for this pytest process."""
    audit_dir = Path(tempfile.mkdtemp(prefix="stes-pytest-"))
    database_path = audit_dir / "stes-test.db"
    os.environ["STES_DATABASE_URL"] = f"sqlite:///{database_path.as_posix()}"
    os.environ["STES_LICENSING_DIR"] = str(audit_dir / "licensing")

    # CRITICAL: clear the lru_cache so get_settings() re-reads the env var
    # This must happen before any app module is imported.
    from app.core.config import get_settings
    get_settings.cache_clear()

    from app.core.licensing import start_local_trial
    start_local_trial()

    from alembic.config import Config
    from alembic import command

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", os.environ["STES_DATABASE_URL"])
    command.upgrade(alembic_cfg, "head")

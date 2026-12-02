import os
import sys
from enum import StrEnum
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


def default_data_dir() -> Path:
    """Return writable data directory (AppData when frozen, ./data in dev)."""
    explicit = os.environ.get("STES_DATA_DIR")
    if explicit:
        return Path(explicit)
    if getattr(sys, "frozen", False):
        local_app_data = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(local_app_data) / "STES" / "data"
    return Path("data")


def _default_database_url() -> str:
    if getattr(sys, "frozen", False) or os.environ.get("STES_DATA_DIR"):
        db_path = (default_data_dir() / "stes.db").resolve()
        return f"sqlite:///{db_path.as_posix()}"
    return "sqlite:///./data/stes.db"


class DeploymentMode(StrEnum):
    STANDALONE = "standalone"
    SERVER = "server"
    CLIENT = "client"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="STES_", extra="ignore")

    app_name: str = "STES 2.0"
    environment: str = "development"
    deployment_mode: DeploymentMode = DeploymentMode.STANDALONE
    database_url: str = _default_database_url()
    server_host: str = "127.0.0.1"
    server_port: int = 8765
    allowed_origins: list[str] = [
        "http://localhost:1420",
        "tauri://localhost",
        "https://tauri.localhost",
        "http://tauri.localhost",
        "null",
        "*",
    ]

    # --- Smart Capture / Vision OCR ---
    gemini_api_key: str | None = None  # Set via STES_GEMINI_API_KEY env var
    gemini_model: str = "gemini-2.0-flash"  # Override with STES_GEMINI_MODEL


@lru_cache
def get_settings() -> Settings:
    return Settings()

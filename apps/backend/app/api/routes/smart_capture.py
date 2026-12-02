"""Smart Capture API routes.

Endpoints:
  POST /smart-capture/parse-text   — text OCR pipeline (always available)
  POST /smart-capture/parse-image  — image OCR pipeline (requires a configured provider)
  GET  /smart-capture/status       — reports provider configuration status
  PUT  /smart-capture/config       — saves Gemini API key to backend config file
"""

from __future__ import annotations

import base64
import json
import logging
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import require_terminal_auth
from app.core.config import get_settings
from app.database.session import get_db
from app.services.smart_capture import SmartCaptureEngine, SmartCaptureResult
from app.services.vision_providers import get_vision_provider

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/smart-capture", tags=["smart-capture"])


# ---------------------------------------------------------------------------
# Config file: stores Gemini API key persistently (server-side only)
# ---------------------------------------------------------------------------
def _ocr_config_path() -> Path:
    return Path(os.environ.get("STES_DATA_DIR", "data")) / "ocr_config.json"


def _load_ocr_config() -> dict:
    path = _ocr_config_path()
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("Failed to read OCR config file %s: %s", path, exc)
    return {}


def _save_ocr_config(data: dict) -> None:
    path = _ocr_config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------
class TextParseRequest(BaseModel):
    text: str = Field(min_length=1)


class ImageParseRequest(BaseModel):
    image_base64: str = Field(min_length=1)
    mime_type: str = "image/jpeg"


class ProviderStatus(BaseModel):
    provider: str  # "gemini" | "mock" | "none"
    model: str
    configured: bool
    source: str  # where the key came from: "env", "config_file", "none"


class ProviderConfigRequest(BaseModel):
    gemini_api_key: str = Field(
        min_length=1, description="Gemini API key (server-side only, never stored in frontend)"
    )
    model: str = "gemini-2.0-flash"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _resolve_api_key() -> tuple[str | None, str]:
    """Return (api_key, source) from env → config file → settings."""
    env_key = os.environ.get("STES_GEMINI_API_KEY")
    if env_key:
        return env_key, "env"

    ocr = _load_ocr_config()
    if ocr.get("gemini_api_key"):
        return ocr["gemini_api_key"], "config_file"

    settings_key = get_settings().gemini_api_key
    if settings_key:
        return settings_key, "settings"

    return None, "none"


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@router.post("/parse-text", response_model=SmartCaptureResult)
def parse_text_order(
    payload: TextParseRequest,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> SmartCaptureResult:
    """Extract handwritten or unstructured order text and match against product inventory."""
    engine = SmartCaptureEngine(db)
    return engine.process_raw_text(payload.text)


@router.post("/parse-image", response_model=SmartCaptureResult)
def parse_image_order(
    payload: ImageParseRequest,
    db: Session = Depends(get_db),
    _auth: str = Depends(require_terminal_auth),
) -> SmartCaptureResult:
    """Process a base64-encoded order-note image through the provider-neutral capture pipeline."""
    try:
        raw_bytes = base64.b64decode(payload.image_base64)
    except Exception as err:
        raise HTTPException(status_code=400, detail="Invalid base64 image data.") from err

    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Empty image data.")

    api_key, _source = _resolve_api_key()
    ocr = _load_ocr_config()
    model = ocr.get("model") or os.environ.get("STES_GEMINI_MODEL") or get_settings().gemini_model
    provider = get_vision_provider(api_key=api_key, model=model)

    if provider is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "No OCR vision provider is configured on this terminal. "
                "Add a Gemini API key in Settings → Smart Capture, "
                "or enter the order text manually."
            ),
        )

    try:
        try:
            extracted_text = provider.extract_text(raw_bytes, mime_type=payload.mime_type)
        except TypeError:
            extracted_text = provider.extract_text(raw_bytes)
    except RuntimeError as exc:
        logger.error("Vision provider error: %s", exc)
        raise HTTPException(
            status_code=503,
            detail=f"Vision provider error: {exc}. Please try again or enter the order text manually.",
        ) from exc

    if not extracted_text.strip():
        raise HTTPException(
            status_code=422,
            detail="The vision provider could not extract any text from the image. "
            "Please try a clearer photo or enter the order text manually.",
        )

    engine = SmartCaptureEngine(db)
    return engine.process_raw_text(extracted_text)


@router.get("/status", response_model=ProviderStatus)
def get_provider_status(
    _auth: str = Depends(require_terminal_auth),
) -> ProviderStatus:
    """Return the current vision provider configuration status (safe — no key data exposed)."""
    api_key, source = _resolve_api_key()
    ocr = _load_ocr_config()
    model = ocr.get("model") or os.environ.get("STES_GEMINI_MODEL") or get_settings().gemini_model

    if api_key:
        provider_name = "gemini"
        configured = True
    else:
        provider_name = "none"
        configured = False

    return ProviderStatus(
        provider=provider_name,
        model=model,
        configured=configured,
        source=source,
    )


@router.put("/config", response_model=ProviderStatus)
def save_provider_config(
    payload: ProviderConfigRequest,
    _auth: str = Depends(require_terminal_auth),
) -> ProviderStatus:
    """Save vision provider configuration (API key stored server-side only, never sent to frontend)."""
    ocr = _load_ocr_config()
    ocr["gemini_api_key"] = payload.gemini_api_key
    ocr["model"] = payload.model
    _save_ocr_config(ocr)

    logger.info("OCR config updated: provider=gemini, model=%s (key redacted).", payload.model)

    return ProviderStatus(
        provider="gemini",
        model=payload.model,
        configured=True,
        source="config_file",
    )


@router.delete("/config", response_model=ProviderStatus)
def clear_provider_config(
    _auth: str = Depends(require_terminal_auth),
) -> ProviderStatus:
    """Clear the saved vision provider API key."""
    _save_ocr_config({})
    logger.info("OCR config cleared.")
    return ProviderStatus(
        provider="none", model=get_settings().gemini_model, configured=False, source="none"
    )

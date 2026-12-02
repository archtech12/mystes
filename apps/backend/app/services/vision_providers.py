"""Provider-neutral vision extraction adapters for Smart Capture.

Implements the CaptureProvider Protocol defined in smart_capture.py.

Provider hierarchy:
  GeminiCaptureProvider  — cloud OCR via Google Gemini Vision API
  MockCaptureProvider    — deterministic stub for unit tests / dev mode

Factory function ``get_vision_provider()`` reads configuration from the
backend settings (STES_GEMINI_API_KEY env var) and returns the best
available concrete provider, or None when nothing is configured.
"""

from __future__ import annotations

import logging
import os

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Prompt used for all Gemini Vision calls
# ---------------------------------------------------------------------------
_EXTRACTION_PROMPT = (
    "You are a shop assistant reading a handwritten customer order note.\n"
    "Your ONLY job is to list each product line you see, one per line, in the format:\n"
    "  <quantity> <product name>\n"
    "Rules:\n"
    "- Extract ONLY product names and quantities that are written in the image.\n"
    "- Do NOT invent prices, totals, VAT, stock levels, or any information not visible.\n"
    "- If you cannot read a word clearly, write your best guess — do not skip it.\n"
    "- Do NOT add any explanation, preamble, or summary.\n"
    "- Output plain text, one item per line, nothing else.\n"
    "Example output:\n"
    "  3 Peak Evaporated Milk\n"
    "  2 Dangote Sugar 1kg\n"
    "  1 Indomie noodles\n"
)


# ---------------------------------------------------------------------------
# MockCaptureProvider
# ---------------------------------------------------------------------------
class MockCaptureProvider:
    """Deterministic test stub — returns a fixed text string for any image.

    Use in automated tests by patching ``get_vision_provider`` or by passing
    a known ``mock_text`` that exercises the matching logic.
    """

    def __init__(self, mock_text: str = "2 Peak Evaporated Milk\n1 Sugar 1kg") -> None:
        self.mock_text = mock_text

    def extract_text(self, image_bytes: bytes, mime_type: str = "image/jpeg") -> str:
        logger.debug(
            "MockCaptureProvider returning pre-defined text (%d bytes, %s).",
            len(image_bytes),
            mime_type,
        )
        return self.mock_text


# ---------------------------------------------------------------------------
# GeminiCaptureProvider
# ---------------------------------------------------------------------------
class GeminiCaptureProvider:
    """Cloud OCR via Google Gemini Vision API (``gemini-1.5-flash`` by default).

    The API key is passed in at construction time — it is NEVER sent to the
    frontend or stored in localStorage.

    Raises:
        RuntimeError: if the Gemini SDK is not installed or the API call fails.
    """

    def __init__(self, api_key: str, model: str = "gemini-1.5-flash") -> None:
        try:
            import google.generativeai as genai  # type: ignore[import-untyped]
        except ModuleNotFoundError as exc:
            raise RuntimeError(
                "google-generativeai is not installed. Run: pip install google-generativeai"
            ) from exc

        self._genai = genai
        self._model_name = model
        genai.configure(api_key=api_key)
        logger.info("GeminiCaptureProvider initialised (model=%s).", model)

    def extract_text(self, image_bytes: bytes) -> str:
        """Upload image bytes to Gemini and return the extracted order text."""
        import io

        from PIL import Image  # type: ignore[import-untyped]

        try:
            image = Image.open(io.BytesIO(image_bytes))
        except Exception as exc:
            raise RuntimeError(f"Cannot decode image: {exc}") from exc

        try:
            model = self._genai.GenerativeModel(self._model_name)
            response = model.generate_content([_EXTRACTION_PROMPT, image])
            extracted = response.text or ""
            logger.debug("Gemini extracted %d chars from image.", len(extracted))
            return extracted.strip()
        except Exception as exc:
            logger.error("Gemini Vision API error: %s", exc)
            raise RuntimeError(f"Gemini Vision API error: {exc}") from exc


# ---------------------------------------------------------------------------
# Fallback: lightweight base64 provider that uses Gemini inline data
# (no Pillow dependency — uses raw bytes directly with inline_data)
# ---------------------------------------------------------------------------
class GeminiInlineCaptureProvider:
    """Alternative Gemini provider that sends image bytes inline without Pillow.

    Preferred when Pillow is not available in the venv.
    """

    def __init__(self, api_key: str, model: str = "gemini-2.0-flash") -> None:
        try:
            import google.generativeai as genai  # type: ignore[import-untyped]
        except ModuleNotFoundError as exc:
            raise RuntimeError(
                "google-generativeai is not installed. Run: pip install google-generativeai"
            ) from exc

        self._genai = genai
        self._model_name = model
        genai.configure(api_key=api_key)
        logger.info("GeminiInlineCaptureProvider initialised (model=%s).", model)

    def extract_text(self, image_bytes: bytes, mime_type: str = "image/jpeg") -> str:
        """Upload image bytes inline and return extracted order text."""
        try:
            model = self._genai.GenerativeModel(self._model_name)
            response = model.generate_content(
                [
                    {"text": _EXTRACTION_PROMPT},
                    {
                        "inline_data": {
                            "mime_type": mime_type or "image/jpeg",
                            "data": image_bytes,
                        }
                    },
                ]
            )
            extracted = response.text or ""
            logger.debug("GeminiInline extracted %d chars from image.", len(extracted))
            return extracted.strip()
        except Exception as exc:
            logger.error("Gemini Vision API error: %s", exc)
            raise RuntimeError(f"Gemini Vision API error: {exc}") from exc


# ---------------------------------------------------------------------------
# Provider factory
# ---------------------------------------------------------------------------
def get_vision_provider(
    api_key: str | None = None,
    model: str | None = None,
) -> GeminiInlineCaptureProvider | MockCaptureProvider | None:
    """Return the best available CaptureProvider, or None when unconfigured.

    Resolution order:
    1. Explicit ``api_key`` argument (used by /smart-capture/config endpoint).
    2. ``STES_GEMINI_API_KEY`` environment variable.
    3. Settings file value (``get_settings().gemini_api_key``).

    When no key is found, returns None — the route layer raises HTTP 503.
    """
    from app.core.config import get_settings  # local import to avoid circular deps

    resolved_key = (
        api_key or os.environ.get("STES_GEMINI_API_KEY") or (get_settings().gemini_api_key or None)
    )
    resolved_model = model or os.environ.get("STES_GEMINI_MODEL") or get_settings().gemini_model

    if not resolved_key:
        return None

    # Prefer the inline provider (no Pillow dependency)
    return GeminiInlineCaptureProvider(api_key=resolved_key, model=resolved_model)

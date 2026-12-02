"""Embedded Nurix Solution Ed25519 public verification keys (never store private keys here)."""

import json

NURIX_PUBLIC_KEYS: dict[str, str] = {
    "nurix-ed25519-2026-01": "iXr76Lw+Cahp84nanWbf9CinpoelJtDD9Wes8iyIt5g=",
}


def canonical_json_bytes(payload: dict) -> bytes:
    """Serialize payload deterministically for Ed25519 signature verification."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

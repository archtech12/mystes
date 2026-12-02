"""Windows DPAPI encryption and machine-level licensing storage paths."""

import base64
import ctypes
import ctypes.wintypes
import os
import sys
from pathlib import Path

CRYPTPROTECT_LOCAL_MACHINE = 0x04
CRYPTPROTECT_UI_FORBIDDEN = 0x01


class _DATA_BLOB(ctypes.Structure):
    _fields_ = [
        ("cbData", ctypes.wintypes.DWORD),
        ("pbData", ctypes.POINTER(ctypes.c_char)),
    ]


def licensing_dir() -> Path:
    """Return persistent machine-level directory (%PROGRAMDATA%\\STES) for licence/trial state."""
    explicit = os.environ.get("STES_LICENSING_DIR")
    if explicit:
        path = Path(explicit)
    elif sys.platform == "win32":
        prog_data = os.environ.get("PROGRAMDATA") or r"C:\ProgramData"
        path = Path(prog_data) / "STES"
    else:
        path = Path.home() / ".stes_licensing"
    path.mkdir(parents=True, exist_ok=True)
    return path


def dpapi_protect(data: bytes) -> bytes:
    """Encrypt bytes using Windows DPAPI (machine-scoped with user-scope fallback)."""
    if sys.platform != "win32":
        return base64.b64encode(data)

    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32

    in_blob = _DATA_BLOB(len(data), ctypes.cast(ctypes.create_string_buffer(data, len(data)), ctypes.POINTER(ctypes.c_char)))
    out_blob = _DATA_BLOB()

    for flags in (
        CRYPTPROTECT_LOCAL_MACHINE | CRYPTPROTECT_UI_FORBIDDEN,
        CRYPTPROTECT_UI_FORBIDDEN,
    ):
        if crypt32.CryptProtectData(
            ctypes.byref(in_blob),
            "STES-Licensing",
            None,
            None,
            None,
            flags,
            ctypes.byref(out_blob),
        ):
            try:
                return ctypes.string_at(out_blob.pbData, out_blob.cbData)
            finally:
                kernel32.LocalFree(out_blob.pbData)

    raise OSError("Windows DPAPI CryptProtectData failed.")


def dpapi_unprotect(encrypted: bytes) -> bytes:
    """Decrypt bytes previously encrypted by dpapi_protect."""
    if sys.platform != "win32":
        return base64.b64decode(encrypted)

    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32

    in_blob = _DATA_BLOB(
        len(encrypted),
        ctypes.cast(ctypes.create_string_buffer(encrypted, len(encrypted)), ctypes.POINTER(ctypes.c_char)),
    )
    out_blob = _DATA_BLOB()

    if not crypt32.CryptUnprotectData(
        ctypes.byref(in_blob),
        None,
        None,
        None,
        None,
        CRYPTPROTECT_UI_FORBIDDEN,
        ctypes.byref(out_blob),
    ):
        raise OSError("Windows DPAPI CryptUnprotectData failed.")

    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        kernel32.LocalFree(out_blob.pbData)

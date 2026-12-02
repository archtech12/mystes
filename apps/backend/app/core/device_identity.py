"""Cryptographic device identity and multi-signal hardware fingerprint."""

import base64
import hashlib
import json
import os
import platform
import socket
import sys
import uuid
from dataclasses import dataclass

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from app.core.dpapi import dpapi_protect, dpapi_unprotect, licensing_dir


@dataclass(frozen=True)
class DeviceIdentity:
    device_id: str
    device_pubkey: str
    fingerprint_hash: str
    hostname_label: str


def _read_windows_machine_guid() -> str:
    if sys.platform != "win32":
        return ""
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Cryptography",
            0,
            winreg.KEY_READ | winreg.KEY_WOW64_64KEY,
        ) as key:
            val, _ = winreg.QueryValueEx(key, "MachineGuid")
            return str(val).strip()
    except OSError:
        return ""


def compute_fingerprint_hash() -> str:
    """Compute a stable SHA-256 hardware fingerprint from multiple OS/hardware signals."""
    signals = {
        "machine_guid": _read_windows_machine_guid(),
        "machine": platform.machine(),
        "processor": platform.processor(),
        "node": socket.gethostname(),
        "system": platform.system(),
        "system_drive": os.environ.get("SystemDrive", ""),
    }
    raw = json.dumps(signals, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def get_or_create_device_identity() -> DeviceIdentity:
    """Load or generate DPAPI-protected Ed25519 device keypair in %PROGRAMDATA%\\STES."""
    folder = licensing_dir()
    key_file = folder / "device.key"
    fingerprint = compute_fingerprint_hash()
    hostname = socket.gethostname() or "STES-PC"

    if key_file.exists():
        try:
            raw = dpapi_unprotect(key_file.read_bytes())
            data = json.loads(raw.decode("utf-8"))
            priv = serialization.load_pem_private_key(
                data["private_pem"].encode("utf-8"), password=None
            )
            pub_raw = priv.public_key().public_bytes(
                encoding=serialization.Encoding.Raw,
                format=serialization.PublicFormat.Raw,
            )
            return DeviceIdentity(
                device_id=data["device_id"],
                device_pubkey=base64.b64encode(pub_raw).decode("ascii"),
                fingerprint_hash=fingerprint,
                hostname_label=hostname,
            )
        except Exception:
            pass

    priv = Ed25519PrivateKey.generate()
    priv_pem = priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")
    pub_raw = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    pub_b64 = base64.b64encode(pub_raw).decode("ascii")
    device_id = f"dev_{hashlib.sha256(pub_raw).hexdigest()[:16]}"

    payload = json.dumps({"device_id": device_id, "private_pem": priv_pem}).encode("utf-8")
    key_file.write_bytes(dpapi_protect(payload))

    return DeviceIdentity(
        device_id=device_id,
        device_pubkey=pub_b64,
        fingerprint_hash=fingerprint,
        hostname_label=hostname,
    )

"""Nurix Solution offline licence issuer CLI.

This tool stays strictly on Nurix Solution's secure signing machine and is NEVER
bundled inside STES desktop installers or repositories with production keys.
"""

import argparse
import base64
import json
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

DEFAULT_KEY_DIR = Path(__file__).resolve().parent / "keys"
DEFAULT_KEY_ID = "nurix-ed25519-2026-01"


def canonical_bytes(payload: dict) -> bytes:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def generate_keypair(key_dir: Path, key_id: str) -> tuple[Path, str]:
    key_dir.mkdir(parents=True, exist_ok=True)
    priv = Ed25519PrivateKey.generate()
    priv_pem = priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    pub_raw = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    pub_b64 = base64.b64encode(pub_raw).decode("ascii")
    priv_path = key_dir / f"{key_id}.priv.pem"
    priv_path.write_bytes(priv_pem)
    (key_dir / f"{key_id}.pub.b64").write_text(pub_b64, encoding="utf-8")
    return priv_path, pub_b64


def sign_entitlement(
    priv_path: Path,
    key_id: str,
    request_data: dict,
    *,
    business_id: str,
    customer_id: str,
    edition: str = "PRO",
    days: int = 365,
    offline_days: int = 30,
    grace_days: int = 15,
    sequence_num: int = 1,
    features: list[str] | None = None,
) -> dict:
    priv = serialization.load_pem_private_key(priv_path.read_bytes(), password=None)
    assert isinstance(priv, Ed25519PrivateKey)

    now = datetime.now(UTC)
    sub_exp = now + timedelta(days=days)
    off_exp = min(sub_exp, now + timedelta(days=offline_days))
    grace_exp = min(sub_exp + timedelta(days=grace_days), off_exp + timedelta(days=grace_days))

    entitlement = {
        "entitlement_id": f"ent_{uuid.uuid4().hex[:16]}",
        "licence_id": f"lic_{uuid.uuid4().hex[:16]}",
        "product_id": "STES",
        "customer_id": customer_id,
        "business_id": business_id,
        "device_id": request_data.get("device_id") or f"dev_{uuid.uuid4().hex[:16]}",
        "device_pubkey": request_data["device_pubkey"],
        "edition": edition.upper(),
        "subscription_status": "ACTIVE",
        "issued_at": now.isoformat(),
        "subscription_expires_at": sub_exp.isoformat(),
        "offline_valid_until": off_exp.isoformat(),
        "offline_grace_until": grace_exp.isoformat(),
        "device_role": request_data.get("device_role", "STANDALONE"),
        "features": features or ["POS", "INVENTORY", "FINANCE", "CUSTOMERS", "REPORTS", "LAN_SERVER"],
        "sequence_num": sequence_num,
        "key_id": key_id,
        "issuer": "Nurix Solution",
    }
    sig = priv.sign(canonical_bytes(entitlement))
    return {
        "entitlement": entitlement,
        "signature": base64.b64encode(sig).decode("ascii"),
        "server_time": now.isoformat(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Nurix Solution STES Offline Licence Issuer")
    sub = parser.add_subparsers(dest="cmd", required=True)

    g = sub.add_parser("keygen", help="Generate a new Nurix Ed25519 signing keypair")
    g.add_argument("--key-id", default=DEFAULT_KEY_ID)

    s = sub.add_parser("issue", help="Sign a .stes-req file into a .stes-lic entitlement")
    s.add_argument("--request", required=True, help="Path to .stes-req JSON file")
    s.add_argument("--out", required=True, help="Output .stes-lic file path")
    s.add_argument("--business-id", default="biz_nurix_customer")
    s.add_argument("--customer-id", default="cust_nurix_customer")
    s.add_argument("--edition", default="PRO")
    s.add_argument("--days", type=int, default=365)
    s.add_argument("--offline-days", type=int, default=30)
    s.add_argument("--grace-days", type=int, default=15)
    s.add_argument("--sequence", type=int, default=1)
    s.add_argument("--key-id", default=DEFAULT_KEY_ID)

    args = parser.parse_args()
    if args.cmd == "keygen":
        priv_path, pub_b64 = generate_keypair(DEFAULT_KEY_DIR, args.key_id)
        print(f"Private key: {priv_path}")
        print(f"Public key (base64): {pub_b64}")
    elif args.cmd == "issue":
        req = json.loads(Path(args.request).read_text(encoding="utf-8"))
        priv_path = DEFAULT_KEY_DIR / f"{args.key_id}.priv.pem"
        signed = sign_entitlement(
            priv_path,
            args.key_id,
            req,
            business_id=args.business_id,
            customer_id=args.customer_id,
            edition=args.edition,
            days=args.days,
            offline_days=args.offline_days,
            grace_days=args.grace_days,
            sequence_num=args.sequence,
        )
        Path(args.out).write_text(json.dumps(signed, indent=2), encoding="utf-8")
        print(f"Issued signed entitlement -> {args.out}")


if __name__ == "__main__":
    main()

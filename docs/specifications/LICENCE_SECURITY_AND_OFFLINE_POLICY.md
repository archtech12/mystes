# STES Licence Security, Entitlement Verification & Offline Policy

---

## 1. Cryptographic Model (Ed25519)
- **Asymmetric Signing:** Novic Solution holds the **Ed25519 private signing key** exclusively inside its licensing backend/KMS. It is **never** shipped in STES installers, frontend bundles, or source control.
- **Embedded Public Key:** STES embeds the Novic Ed25519 public verification key (`key_id` -> 32-byte public key) in the backend binary (`apps/backend/app/core/licensing_keys.py`). Key rotation is supported via `key_id` allowing multiple trusted public keys during transition windows.
- **Canonical Payload:** Entitlement JSON is serialized canonically (UTF-8, sorted keys, no whitespace: `json.dumps(payload, sort_keys=True, separators=(",", ":"))`) before Ed25519 signing and verification.

---

## 2. Device Identity & Secure Local Storage
- **Device Keypair:** On first run, STES generates an **Ed25519 device keypair**. The private key is encrypted via Windows **DPAPI** (`CryptProtectData` with `CRYPTPROTECT_LOCAL_MACHINE` or TPM-backed CNG where available) and stored in `%PROGRAMDATA%\STES\device.key` (machine-wide, surviving Windows user-account changes and app reinstalls).
- **Hardware Fingerprint Signal:** A SHA-256 hash combining Windows `MachineGuid` (registry), SMBIOS/motherboard UUID, primary OS disk volume serial, and CPU identifier — never relying on a single MAC address or IP alone. Minor hardware changes (e.g. RAM/NIC) still match the device keypair; major motherboard/OS-disk replacement uses Novic's Device Transfer/Deactivate flow.
- **Local Entitlement Storage:** Stored DPAPI-encrypted in `%PROGRAMDATA%\STES\entitlement.dat` alongside a monotonic time anchor (`last_seen_utc`, `last_sequence_num`). Because it lives in `%PROGRAMDATA%\STES` (outside `%LOCALAPPDATA%` user profile and app install dir), uninstalling/reinstalling STES or switching Windows users **does not reset a 30-day trial**.

---

## 3. Entitlement Verification Checks (STES Backend)
On every startup and before any protected mutation, the STES backend verifies:
1. **Valid Ed25519 signature** against embedded `key_id` public key (rejects modified or forged entitlements).
2. **Product binding:** `entitlement.product_id == "STES"`.
3. **Device binding:** `entitlement.device_pubkey == local_device_pubkey` (rejects entitlements copied from another PC).
4. **Monotonic sequence:** `entitlement.sequence_num >= stored_max_sequence_num` (prevents replaying older entitlements).
5. **Clock rollback detection:** Current UTC time must be `>= stored_last_seen_utc - 5 minutes` and `>= entitlement.issued_at`. Significant backward clock tampering invalidates the offline window until an online signed `server_time` refresh succeeds.
6. **LAN Server Verification of Clients:** In `server` mode, every LAN client must present its own signed client entitlement; the server verifies its Ed25519 signature locally and checks `client_ent.business_id == server_ent.business_id`. Unregistered clients are rejected (`403`).

---

## 4. Subscription States & Extended Offline Policy

| State | Condition | ERP Access |
|---|---|---|
| **Active Trial** | `status == TRIAL` & `now <= subscription_expires_at` & within offline window | Full access + Trial countdown |
| **Active Subscription** | `status == ACTIVE` & `now <= offline_valid_until` | Full access |
| **Offline Grace (Connectivity)** | `offline_valid_until < now <= offline_grace_until` (e.g. 30d + 15d) | Full access + Urgent `"Connect to internet"` warning |
| **Payment Grace** | `status == PAST_DUE` & `now <= grace_until` | Full access + Renewal reminder |
| **Expired / Offline Grace Ended** | `now > offline_grace_until` or `now > subscription_expires_at` | **Read-only** (history, reports, backups, exports, renewal allowed; POS sales, GRN, payments, stock edits **blocked**) |
| **Suspended / Revoked** | `status in (SUSPENDED, REVOKED)` (upon online refresh/CRL) | **Read-only** + Support/renewal notice |

> **Known Offline Limitation:** A completely air-gapped computer cannot receive an immediate remote revocation until it next connects to the internet or imports a new `.stes-lic` file. The bounded `offline_valid_until` window (default 30 days + 15-day grace) limits maximum exposure.

# STES Licensing and Activation — Repository Audit

**Date:** 2026-12-01  
**Scope:** Read-only inspection of `d:\user\SmartTrade` against `activat.md` requirements.

---

## 1. Current Architecture Inventory (Observed)

| Area | Current Implementation | Relevant Files |
|---|---|---|
| **Desktop Shell** | Tauri v2 (`^2.0.0`, Rust `tauri 2.12.7`, `tauri-plugin-shell 2.6.0`), WebView2 | `apps/desktop/src-tauri/Cargo.toml`, `apps/desktop/src-tauri/src/main.rs` |
| **Frontend Stack** | React `18.3.1`, TypeScript `5.6.2`, Vite `5.4.0`, Tailwind CSS `3.4.14`, Zustand `5.0.2`, Vitest `2.1.9` | `apps/desktop/package.json` |
| **Backend Stack** | Python `>=3.11`, FastAPI `>=0.115`, Uvicorn `>=0.30`, SQLAlchemy `>=2.0`, Alembic `>=1.13`, Pydantic Settings `>=2.5`, HTTPX `>=0.27` | `apps/backend/pyproject.toml` |
| **Database & Migrations** | SQLite (WAL mode) at `./data/stes.db` (or `%LOCALAPPDATA%\STES\data\stes.db` when frozen); Alembic revisions `0001` through `20261201_0011`, auto-upgraded on FastAPI startup | `apps/backend/app/main.py`, `apps/backend/alembic/versions/` |
| **Staff Auth & RBAC** | `users`, `user_sessions`, `user_activity_logs` tables; PBKDF2-HMAC-SHA256 password/PIN hashing; `require_terminal_auth`, `get_current_user`, `require_role` | `apps/backend/app/models/auth.py`, `app/core/auth.py`, `app/core/security.py` |
| **Deployment & LAN Auth** | `DeploymentWizard` (`standalone`, `server`, `client`); `deployment.json`; 32-byte `server_pairing_token` verified via `X-STES-Terminal` (`secrets.compare_digest`); localhost-only `/local-token` | `apps/backend/app/core/deployment.py`, `app/api/routes/deployment.py`, `apps/desktop/src/deployment.tsx` |
| **Settings & Storage** | `AppMetadata` key-value table (shop profile); `localStorage` caches (`stes-user-token`, `stes-client-terminal-token`, `stes-client-server-url`, `stes-business-profile`) | `apps/backend/app/models/app_metadata.py`, `apps/desktop/src/api.ts`, `apps/desktop/src/store.ts` |
| **Packaging & Installer** | Tauri NSIS (`.exe`) and WiX MSI (`.msi`) configured; PyInstaller sidecar script (`build_sidecar.ps1`) + `sidecar_entry.py` prepared | `apps/desktop/src-tauri/tauri.conf.json`, `apps/backend/build_sidecar.ps1` |
| **Testing** | Backend `pytest` (`55 passed, 1 skipped`, isolated temp SQLite via `conftest.py`); Frontend `vitest` (`16 passed`) | `apps/backend/tests/`, `apps/desktop/src/*.test.*` |

---

## 2. What Exists vs. What Is Missing for Licensing

### Existing Reusable Code
- **Startup Gate Pattern:** `DeploymentGate` -> `AuthGate` -> `App` in `apps/desktop/src/main.tsx` provides a clean layered gate where an `ActivationGate` can sit before `DeploymentGate` (or integrated into first-launch onboarding).
- **Terminal Token Middleware:** `require_terminal_auth` in `app/core/auth.py` already gates every business route in `server` mode; it can be extended to enforce **device licence/entitlement validity** on the local server and client terminals.
- **Role-Based Access Control:** `require_role` is already wired on POS, Inventory, Finance, Customers, Reports, and System routes; read-only vs. mutation separation for expired subscriptions maps directly onto these route boundaries.
- **HTTP Client (`httpx`):** Already in `apps/backend/pyproject.toml` for outbound HTTPS calls to the Novic Licence Management Platform.
- **Backup & Export:** `system.py` already supports consistent SQLite online backups and downloads, which must remain accessible even if a subscription expires.

### Missing Capabilities (To Be Built)
1. **Cryptographic & DPAPI Dependencies:** Neither `cryptography` (Ed25519 signing/verification & device keypairs) nor Windows DPAPI bindings (`pywin32` or `ctypes` `CryptProtectData` / `CryptUnprotectData`) are currently in `pyproject.toml`.
2. **Device Identity:** No cryptographic device keypair, hardware fingerprint collector, or persistent machine-level device ID exists.
3. **Local Entitlement Store & Verifier:** No local signed entitlement storage (`ProgramData` / `AppData` + DPAPI), clock-rollback monotonic anchor, or offline grace policy engine exists.
4. **Central Novic Licence Management Platform:** No separate PostgreSQL-backed FastAPI licensing service, admin portal, or customer portal exists in the repository.
5. **Activation & Trial UI:** No first-launch activation screen, 30-day trial trigger, offline activation request/response import/export, or subscription status banner exists.
6. **Code Signing & Auto-Update:** `tauri.conf.json` has no Windows Authenticode signing configuration or `tauri-plugin-updater` configured yet.
7. **OS Credential Storage for Pairing Tokens:** `client_pairing_token` is currently stored in `localStorage` and `deployment.json` in plaintext.

---

## 3. Compatibility & Integration Notes
- **Python 3.11+ / FastAPI / SQLAlchemy / Alembic:** Fully compatible with `cryptography` (pure wheel for Windows x64, works inside PyInstaller) for Ed25519 (`Ed25519PrivateKey` / `Ed25519PublicKey`) and standard Windows `ctypes.windll.crypt32` (`CryptProtectData` / `CryptUnprotectData`) with zero extra native build tools required.
- **Offline-First Guarantee:** Because `apps/backend` runs locally in `standalone` and `server` modes, entitlement verification must happen inside the **backend** (not just React UI) so API mutations are cryptographically gated even if UI state is bypassed.
- **Database Separation:** The central Novic Licensing DB (PostgreSQL, hosted by Novic Solution) must remain completely separate from the customer's local `stes.db`.

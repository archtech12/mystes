# STES Licensing & Activation — Implementation Roadmap

**Scope Note:** Per product direction, the **Novic Solution Web Licence Portal (Admin + Customer Portals + Online Payment Gateway)** is a **Future Phase**. Immediate implementation focuses on **STES local cryptographic enforcement, 30-day trial protection, and offline `.stes-lic` activation** (issuable via a lightweight Novic CLI tool until the cloud portal is launched).

---

## Immediate Phase A: STES Cryptographic Core & Offline Entitlement Verifier
- **Deliverables:**
  - Add `cryptography` to `apps/backend/pyproject.toml`.
  - Implement Windows DPAPI storage (`%PROGRAMDATA%\STES\device.key` and `entitlement.dat`) + hardware fingerprint signal collector.
  - Implement Ed25519 canonical signature verifier (embedded Novic public key), clock-rollback monotonic anchor, and subscription/trial state evaluator.
  - Add FastAPI dependency gating business mutations to read-only when expired/suspended (keeping history, reports, backups, exports, and renewal accessible).
  - Provide a lightweight **Novic Offline Issuer CLI** (run only on Novic's secure machine, never bundled in STES) to sign `.stes-lic` entitlements from `.stes-req` requests.
- **Verification:** Pytest suite covering forged signatures, wrong-device entitlements, clock rollback, 30-day trial persistence across reinstalls, and read-only enforcement.

## Immediate Phase B: First-Launch Activation UX & LAN Client Enforcement
- **Deliverables:**
  - Add `ActivationGate` before `DeploymentGate` in `apps/desktop/src/main.tsx`.
  - Support: Start 30-Day Local Trial, Export `.stes-req`, Import `.stes-lic`, Renewal/Support info, and Backup/Restore access before activation.
  - Enforce per-device signed entitlement checks on LAN Server for LAN Clients (`X-STES-Device-Entitlement`), and move `client_pairing_token` to DPAPI/OS credential storage.
- **Verification:** Standalone, Server, and LAN Client E2E tests.

---

## Future Phase C: Novic Solution Cloud API & Web Portals (Deferred)
- **Deliverables:**
  - Hosted PostgreSQL + FastAPI Novic Licensing Service (`/activations`, `/trials/start`, `/entitlements/refresh`, `/licences/validate`).
  - **Novic Administration Portal** (React + Tailwind): Customers, businesses, plans, subscriptions, device seats, trial monitoring, offline request approvals, and audit logs.
  - **Optional Customer Portal** + **Payment Provider Integration** (Paystack/Flutterwave webhook verification + manual bank transfer confirmation).
- **Compatibility:** Because Immediate Phases A & B already use the exact Ed25519 canonical entitlement schema and `.stes-req`/`.stes-lic` format, upgrading STES to talk to the Future Cloud Portal requires **zero breaking changes** to local entitlements or customer `stes.db` data.

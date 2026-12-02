# STES Licensing and Activation — System Architecture

**Owner:** Novic Solution  
**First Product:** Smart Trade ERP System (STES 2.0)  
**Model:** Subscription-only (30-day trial + paid individual device subscriptions)

---

## 1. Architectural Separation of Concerns

```
+-------------------------------------------------------------------+
|               NOVIC LICENCE MANAGEMENT PLATFORM                   |
|  (Cloud / Novic Infrastructure — PostgreSQL + FastAPI + React)    |
|  - Customers & Businesses    - Subscription Plans & Lifecycles    |
|  - 30-Day Trial Registry     - Device Seats & Activations         |
|  - Ed25519 Signing Key (HSM/KMS) - Payment Provider Verification  |
|  - Admin Portal & Optional Customer Portal                        |
+---------------------------------+---------------------------------+
                                  |
             HTTPS (Activation, Renewal, Heartbeat, Offline Blob)
                                  |
          +-----------------------+-----------------------+
          v                                               v
+-------------------------------+       +-------------------------------+
|   STES STANDALONE / SERVER    |       |      STES LAN CLIENT          |
|  (Customer Windows PC)        |       |  (Additional Shop Terminal)   |
|  - Tauri Shell + React UI     |  LAN  |  - Tauri Shell + React UI     |
|  - Local FastAPI Backend      |<----->|  - Local FastAPI (Client Mode)|
|  - Embedded Ed25519 PubKey    | HTTP  |  - Own Device Keypair + DPAPI |
|  - DPAPI-Protected Device Key |       |  - Own Signed Entitlement     |
|  - Authoritative SQLite DB    |       |  - No Local Business SQLite   |
+-------------------------------+       +-------------------------------+
```

### Component Responsibilities
1. **Novic Licence Management Platform (Future Cloud Phase / Immediate Offline CLI):**
   - *Future Phase:* Hosted PostgreSQL + FastAPI service with Admin & Customer Portals, payment webhooks, and online `/activations` & `/entitlements/refresh`.
   - *Immediate Phase:* Lightweight Novic-only CLI signer that issues signed `.stes-lic` entitlement files from `.stes-req` device requests using Novic's Ed25519 private key.
2. **STES Desktop Application (Standalone / LAN Server):**
   - Generates and protects an asymmetric device keypair (Windows DPAPI `LOCAL_MACHINE` / TPM CNG where available).
   - Verifies the signed entitlement locally using the embedded Novic Ed25519 public key.
   - Enforces read-only mode on business mutations when expired/suspended/revoked, while preserving backups, exports, and renewal.
3. **STES Local Server (LAN Host) + LAN Client:**
   - **Individual Device Licensing Rule:** A LAN client cannot piggyback on the server's entitlement. Each LAN client has its own `device_id`, device keypair, and signed entitlement.
   - On LAN requests, the client presents both `X-STES-Terminal` (LAN pairing token) and its `X-STES-Device-Entitlement` (or proves possession via a short-lived signed device challenge). The LAN server verifies the Ed25519 signature locally (offline-capable!) and checks `entitlement.business_id == server_entitlement.business_id` and `entitlement.device_role == "CLIENT"` before granting API access.

---

## 2. Core Data Flows

### Online Activation (Account or Licence Code or 30-Day Trial)
1. STES generates/loads its local device keypair (`device_pubkey`) and hardware signal hash (`device_fingerprint`).
2. User chooses: Licence Code, Novic Account Sign-in, or Start 30-Day Trial.
3. STES sends `POST /api/licensing/v1/activations` with `device_pubkey`, `device_fingerprint`, `product_code="STES"`, `device_role`, and credential/code/trial request.
4. Central server validates eligibility/seats, registers `device_id`, and signs an Ed25519 entitlement JSON payload.
5. STES verifies the Ed25519 signature using the embedded public key, stores the entitlement + monotonic time anchor in DPAPI-protected local storage, and unlocks business onboarding (`DeploymentWizard` -> `AuthGate`).

### Offline Activation (Air-Gapped Shop)
1. STES generates an `.stes-req` JSON file (containing `device_pubkey`, `device_fingerprint`, `product_code`, `request_nonce`, and optional licence code).
2. Operator uploads the request file on any internet-connected phone/PC via the Novic Customer/Admin Portal.
3. Portal returns a signed `.stes-lic` entitlement file.
4. Operator imports `.stes-lic` into STES; STES verifies signature, nonce, and `device_pubkey` match, then activates offline.

### Background Renewal & Heartbeat
- When internet is reachable, STES performs a non-blocking background refresh (`POST /api/licensing/v1/entitlements/refresh`) once every 24 hours (with exponential backoff on failure) to extend `offline_valid_until`, pick up subscription renewals, or receive revocations.
- Failure to reach the internet never interrupts active POS/ERP operations while the signed offline window remains valid.

# Novic Licensing Platform — API Specification

**Base URL:** `https://licensing.novicsolution.com/api/licensing/v1` (HTTPS required)

---

## 1. Public / Device Activation Endpoints

| Method & Path | Purpose | Auth | Idempotency / Replay |
|---|---|---|---|
| `POST /auth/register` | Optional customer portal account registration | Public (rate-limited) | Email uniqueness |
| `POST /auth/login` | Customer account login (returns short-lived JWT + refresh) | Public (rate-limited) | — |
| `POST /trials/start` | Start 30-day trial (checks `fingerprint_hash` + `device_pubkey`) | Public (rate-limited) | `Idempotency-Key` header |
| `POST /licences/validate` | Validate licence code status & remaining seats (without activating) | Public (rate-limited) | — |
| `POST /activations` | Register device & issue signed entitlement (via code OR account + `business_id`) | Bearer JWT or `licence_code` | `Idempotency-Key` + `request_nonce` |
| `POST /activations/offline-request` | Submit `.stes-req` (via Customer/Admin Portal) and receive `.stes-lic` | Portal JWT / Admin JWT | `request_nonce` UNIQUE |
| `POST /entitlements/refresh` | Refresh signed entitlement, server time anchor, and check revocations | Device Signature (`X-Device-Id`, `X-Device-Sig`, `X-Timestamp`) | Timestamp window (±5 min) |
| `POST /devices/{device_id}/deactivate` | Release device seat (for transfer or replacement) | Customer/Admin JWT | Audit logged |

### Sample `POST /activations` Request & Response
```json
// Request
{
  "product_code": "STES",
  "activation_mode": "LICENCE_CODE",
  "licence_code": "STES-XXXX-XXXX-XXXX",
  "device": {
    "device_pubkey": "<base64-ed25519-pub>",
    "fingerprint_hash": "<sha256-hardware-signals>",
    "hostname_label": "COUNTER-1-PC",
    "device_role": "SERVER"
  },
  "request_nonce": "9e8d7c6b-..."
}

// Response (200 OK)
{
  "entitlement": {
    "entitlement_id": "ent_01J...",
    "licence_id": "lic_01J...",
    "product_id": "STES",
    "customer_id": "cust_01J...",
    "business_id": "biz_01J...",
    "device_id": "dev_01J...",
    "device_pubkey": "<base64-ed25519-pub>",
    "edition": "PRO",
    "subscription_status": "ACTIVE",
    "issued_at": "2026-12-01T19:00:00Z",
    "subscription_expires_at": "2027-12-01T19:00:00Z",
    "offline_valid_until": "2026-12-31T19:00:00Z",
    "offline_grace_until": "2027-01-15T19:00:00Z",
    "device_role": "SERVER",
    "features": ["POS", "INVENTORY", "FINANCE", "REPORTS", "LAN_SERVER"],
    "sequence_num": 1,
    "key_id": "novic-ed25519-2026-01"
  },
  "signature": "<base64-ed25519-signature-over-canonical-json>",
  "server_time": "2026-12-01T19:00:00Z"
}
```

---

## 2. Payment & Subscription Endpoints
- `POST /payments/checkout`: Creates a pending `payments` record and returns provider checkout URL (via `PaymentProvider` interface).
- `POST /payments/webhook/{provider}`: Verifies provider HMAC signature, queries provider verification API (`amount`, `currency`, `status`), updates `subscriptions.current_period_end`, and logs audit event. Never trusts frontend redirects.
- `POST /admin/payments/manual-confirm`: Authorised Novic admin confirms bank transfer with bank reference + proof note.

---

## 3. Administration Portal Endpoints (`ROLE: NOVIC_ADMIN`)
- `GET/POST /admin/customers`, `GET/POST /admin/businesses` (supports accountless customers)
- `GET/POST/PATCH /admin/plans`, `POST /admin/subscriptions`, `POST /admin/subscriptions/{id}/renew`
- `POST /admin/licences/issue`, `POST /admin/licences/{id}/suspend`, `POST /admin/licences/{id}/revoke`
- `POST /admin/devices/{id}/deactivate`, `POST /admin/devices/transfer`
- `GET /admin/trials`, `GET /admin/activation-requests`, `GET /admin/audit-logs`

---

## 4. Security Rules
- **Rate Limiting:** Strict per-IP and per-licence-code throttling on `/licences/validate`, `/trials/start`, `/activations`, and `/auth/login`.
- **Zero Client Trust:** Server never accepts `subscription_status`, `expires_at`, `seat_limit`, or `payment_status` from the desktop client.
- **No Secret Logging:** `licence_code`, `password`, and `signature` private inputs are never written to application logs.

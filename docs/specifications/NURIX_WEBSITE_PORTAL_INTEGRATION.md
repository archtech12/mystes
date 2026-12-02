# Nurix Solutions — Website, Customer Portal & Licensing Integration Plan

**Status:** Draft for Review (No implementation started per project direction)  
**Scope:** Integrating the STES 2.0 Licensing & Activation Portal into the official **Nurix Solutions** company website.

---

## 1. Current State Inspection

### Existing Licensing Portal (`apps/licensing-portal`)
- **Backend (`apps/licensing-portal/main.py`):** FastAPI service with SQLite (`portal.db`) and Ed25519 signing via `tools/nurix-licence-issuer/keys/nurix-ed25519-2026-01.priv.pem`.
- **Current Endpoints:**
  - Admin-only: `/api/admin/login`, `/api/admin/overview`, `/api/admin/customers`, `/api/admin/licences`, `/api/admin/devices`, `/api/admin/offline-sign`.
  - Device v1: `/api/licensing/v1/licences/validate`, `/api/licensing/v1/activations`.
- **Current UI (`apps/licensing-portal/static/index.html`):** Single-page admin-only interface (no public Nurix Solutions website, no customer self-service portal).

### Existing Company Website
- **Not present in this repository** (`d:\user\SmartTrade` contains `apps/backend`, `apps/desktop`, `apps/licensing-portal`, and `tools/nurix-licence-issuer`).
- If an external Nurix Solutions website repo already exists (e.g., Next.js, React, or static site), this plan supports connecting it directly to the central licensing API or hosting it together under one unified domain.

---

## 2. Recommended Routing & Domain Strategy

To ensure the Licensing Portal is clearly part of the **Nurix Solutions** brand while keeping admin operations isolated:

| Surface | Recommended URL / Route | Purpose | Access Level |
|---|---|---|---|
| **Company Website** | `https://nurixsolutions.com/` (`/about`, `/services`, `/products`, `/stes`, `/contact`) | Company presence, STES product showcase, pricing, and **"Customer Portal"** link | Public |
| **Customer Portal** | `https://nurixsolutions.com/portal` (or `portal.nurixsolutions.com`) | Customer login/register, subscriptions, device seats, `.stes-req`/`.stes-lic` offline activation, renewals, invoices, support | Authenticated Customers |
| **Admin Portal** | `https://admin.nurixsolutions.com` (or `nurixsolutions.com/admin` behind IP/VPN + strict auth) | Nurix staff only: customer/business management, licence issuance, suspension/revocation, payment confirmation, audit logs | Restricted `NURIX_ADMIN` |
| **Central Licensing API** | `https://api.nurixsolutions.com/api/licensing/v1` (or `/api/licensing/v1` via reverse proxy) | Used by STES Desktop app, Customer Portal, and Admin Portal | Public rate-limited + JWT/Device-sig auth |

**Why `/portal` + `api.nurixsolutions.com` (or `/api/licensing/v1`):**
- Keeping `/portal` on `nurixsolutions.com` preserves unified branding, shared navigation back to the STES product page, and SEO/trust.
- Isolating the Admin Portal on a separate route/subdomain (`admin.nurixsolutions.com`) prevents accidental exposure of administrative controls to customers.
- Using one Central Licensing API avoids duplicating licensing logic or creating separate databases.

---

## 3. Target System Architecture

```text
                        [ Public Internet / HTTPS ]
                                     │
                     Reverse Proxy (Nginx / Caddy / Cloudflare)
          ┌──────────────────────────┼──────────────────────────┐
          ▼                          ▼                          ▼
  Nurix Website &             Admin Portal               STES 2.0 Desktop
  Customer Portal          (NURIX_ADMIN only)          (Online / Offline)
  (/, /stes, /portal)            (/admin)              (Windows Installer)
          │                          │                          │
          └──────────────────────────┼──────────────────────────┘
                                     ▼
                  Central Licensing API (FastAPI)
                  - Public Auth & Rate Limiting
                  - Customer Portal Endpoints (JWT)
                  - Admin Endpoints (NURIX_ADMIN JWT)
                  - Device Activation & Refresh (/api/licensing/v1)
                  - Protected Ed25519 Signing Service (Server-side only)
                                     │
                                     ▼
                    Central Licensing Database
               (SQLite locally -> PostgreSQL in prod)
```

---

## 4. Portal Separation & Functional Scope

### A. Public Company Website
- **Sections:** Home, About Us, Our Services, Products, **STES 2.0 Product Page** (features, editions, pricing, installer download), Contact, and a prominent **Customer Portal / Licensing** CTA in the header.

### B. Customer Portal (`ROLE: CUSTOMER`)
- Customer registration & login (email + password hashed with Argon2/bcrypt, JWT session).
- Business profile & active STES subscription details (edition, expiry, seat quota).
- View/copy licence keys, activate/deactivate own device seats.
- **Offline Activation:** Upload `.stes-req` and download `.stes-lic` **only** for the customer's own active, paid licences.
- Subscription renewal (Paystack/Flutterwave checkout or manual bank transfer proof) & payment history.
- Support / renewal contact view.

### C. Administration Portal (`ROLE: NURIX_ADMIN`)
- Strictly separated login and route guard (`ROLE: NURIX_ADMIN` required on all `/api/admin/*` routes).
- Customer & business management (including walk-in/accountless businesses).
- Product & subscription plan management (`STANDARD`, `PRO`, `ENTERPRISE`).
- Licence issuance, suspension, revocation, and manual renewal.
- Device seat management & device transfers.
- Payment verification (Paystack/Flutterwave webhook logs + manual bank transfer approval).
- Full immutable audit log viewer.

---

## 5. Required Architectural Changes for Production

To evolve the existing `apps/licensing-portal` into this integrated production platform **without breaking STES 2.0**:

1. **Database Schema Extensions (Single Central DB):**
   - Keep existing `customers`, `licences`, `devices`, and `audit_logs` tables.
   - Add `customer_accounts` (email, password_hash, linked `customer_id`), `plans` (edition, price, duration, seat defaults), `subscriptions`, and `payments` (gateway reference, status, manual confirmation).
   - Support PostgreSQL (`DATABASE_URL`) in production while keeping SQLite fallback for local development.
2. **Customer Auth & Self-Service Endpoints:**
   - Add `POST /api/licensing/v1/auth/register`, `POST /api/licensing/v1/auth/login`, `GET /api/portal/me`, `POST /api/portal/offline-activate` (scoped strictly to the logged-in customer's active licence + available seats), and `POST /api/portal/devices/{id}/deactivate`.
3. **Device Lifecycle Endpoints (STES Desktop Compatibility):**
   - Add `POST /api/licensing/v1/trials/start` and `POST /api/licensing/v1/entitlements/refresh` per `LICENSING_API_SPECIFICATION.md`.
4. **Key & Secret Protection:**
   - Move `nurix-ed25519-2026-01.priv.pem` out of any web-served directory; inject via `NURIX_PRIV_KEY_PATH` / environment secret in production.
   - Never expose private keys, `NURIX_PORTAL_SECRET`, or admin credentials in frontend code.
5. **Security & Deployment Hardening:**
   - Enforce HTTPS, strict CORS (`nurixsolutions.com`), per-IP/per-code rate limiting on `/auth/*`, `/activations`, and `/licences/validate`, and automated daily database backups.

---

## 6. Compatibility Guarantee

- **Zero Breaking Changes to STES 2.0 Desktop:** Existing Ed25519 canonical signature verification, `%PROGRAMDATA%\STES` DPAPI storage, 30-day trial protection, and `.stes-req` / `.stes-lic` offline activation continue to work identically.

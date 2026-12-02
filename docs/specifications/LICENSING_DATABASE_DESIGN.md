# Novic Licensing Platform — Central Database Design (PostgreSQL)

The central licensing database is strictly isolated from customer `stes.db` files and hosted on Novic Solution infrastructure.

---

## 1. Entity-Relationship Overview

```
customers (1) ──< (0..1) customer_accounts
    │
    └──< (1..*) businesses
                    │
                    ├──< subscriptions >── subscription_plans >── editions >── products
                    │         │
                    │         ├──< licences ──< devices (via device_activations)
                    │         │                   │
                    │         └──< payments       └──< entitlement_history
                    │                                       │
                    └──< trial_records                      └──< revocation_records
```

---

## 2. Core Tables, Keys & Constraints

| Table | Primary Key | Key Columns & Constraints | Purpose |
|---|---|---|---|
| `customers` | `id` (UUID) | `customer_code` (UNIQUE), `name`, `email` (INDEX), `phone` (INDEX), `has_account` (BOOL), `status` | Represents both account-holding and accountless customers |
| `customer_accounts` | `id` (UUID) | `customer_id` (FK UNIQUE), `email` (UNIQUE), `password_hash` (Argon2id), `mfa_secret`, `is_verified` | Optional login credentials for self-service portal |
| `businesses` | `id` (UUID) | `customer_id` (FK), `business_name`, `country` (`NG`), `tax_id`, `recovery_contact`, `status` | Tenant isolation boundary; all subscriptions/devices belong to a business |
| `products` | `id` (UUID) | `code` (UNIQUE, e.g. `STES`), `name`, `active_signing_key_id` | Multi-product support starting with STES |
| `editions` | `id` (UUID) | `product_id` (FK), `code` (UNIQUE per product: `STARTER`, `PRO`, `ENTERPRISE`), `feature_flags` (JSONB) | Feature/module matrix |
| `subscription_plans` | `id` (UUID) | `edition_id` (FK), `code` (UNIQUE), `billing_cycle` (`MONTHLY`, `ANNUAL`), `price_ngn` (NUMERIC(12,2)), `included_seats` (INT), `offline_ttl_days` (INT DEFAULT 30), `offline_grace_days` (INT DEFAULT 15) | Configurable commercial plans & offline defaults |
| `subscriptions` | `id` (UUID) | `business_id` (FK), `plan_id` (FK), `status` (`TRIAL`, `ACTIVE`, `PAST_DUE`, `EXPIRED`, `SUSPENDED`, `REVOKED`), `seat_limit` (INT), `starts_at`, `current_period_end`, `grace_until` | Authoritative subscription lifecycle |
| `licences` | `id` (UUID) | `subscription_id` (FK), `licence_code_hash` (UNIQUE), `code_prefix` (VARCHAR(12)), `status` (`ISSUED`, `ACTIVE`, `SUSPENDED`, `REVOKED`), `max_activations` | Licence keys for accountless or direct activation (never store plaintext code after issuance) |
| `devices` | `id` (UUID) | `business_id` (FK), `device_pubkey` (TEXT UNIQUE), `fingerprint_hash` (VARCHAR(128), INDEX), `hostname_label`, `device_role` (`STANDALONE`, `SERVER`, `CLIENT`), `status` (`ACTIVE`, `DEACTIVATED`, `REVOKED`), `first_seen_at`, `last_seen_at` | Individual registered computers |
| `device_activations` | `id` (UUID) | `device_id` (FK), `subscription_id` (FK), `licence_id` (FK NULL), `activated_at`, `deactivated_at` (NULL), `deactivation_reason`; **Partial Unique Index** `(device_id) WHERE deactivated_at IS NULL` | Tracks active seat consumption cleanly |
| `trial_records` | `id` (UUID) | `product_id` (FK), `fingerprint_hash` (INDEX), `device_pubkey` (INDEX), `business_id` (FK), `started_at`, `expires_at`, `converted_subscription_id` (FK NULL) | Prevents repeat 30-day trials on same hardware/business |
| `payments` | `id` (UUID) | `subscription_id` (FK), `provider` (`PAYSTACK`, `FLUTTERWAVE`, `MANUAL_TRANSFER`), `provider_ref` (UNIQUE), `amount` (NUMERIC(12,2)), `currency` (`NGN`), `status` (`PENDING`, `VERIFIED`, `FAILED`), `verified_by_admin_id` (NULL), `verified_at` | Server-verified payment & manual transfer records |
| `entitlement_history` | `id` (UUID) | `device_id` (FK), `subscription_id` (FK), `sequence_num` (BIGINT), `issued_at`, `offline_valid_until`, `payload_sha256`, `key_id` | Monotonic sequence prevents entitlement replay/downgrade |
| `activation_requests` | `id` (UUID) | `request_nonce` (UNIQUE), `device_pubkey`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `payload_json`, `reviewed_by` | Offline `.stes-req` / `.stes-lic` workflow |
| `revocation_records` | `id` (UUID) | `target_type` (`DEVICE`, `LICENCE`, `SUBSCRIPTION`), `target_id`, `reason`, `revoked_at`, `revoked_by` | Audit & CRL/refresh check source |
| `audit_logs` | `id` (BIGSERIAL) | `actor_type` (`ADMIN`, `CUSTOMER`, `SYSTEM`, `DEVICE`), `actor_id`, `business_id` (INDEX), `action`, `metadata_json`, `ip_address`, `created_at` | Append-only security & compliance log |

---

## 3. Accountless Customers & Data Lifecycle
- **Accountless Representation:** When a customer buys via WhatsApp/bank transfer or activates with a licence code without creating a portal login, Novic creates a `customers` row (`has_account = false`), a `businesses` row, a `subscriptions` row, and an issued `licences` row. If they later register a portal account, an admin or verified email/phone claim links a `customer_accounts` row to the existing `customer_id` without migrating or losing devices.
- **Transaction Boundaries:** Seat allocation (`SELECT COUNT(*) FROM device_activations WHERE subscription_id = :id AND deactivated_at IS NULL FOR UPDATE` on the parent `subscriptions` row) runs inside a serializable/row-locked PostgreSQL transaction so concurrent activations can never exceed `seat_limit`.
- **Retention:** `audit_logs`, `payments`, and `entitlement_history` are append-only and retained for 7 years; `devices` are deactivated (`deactivated_at`), never hard-deleted.

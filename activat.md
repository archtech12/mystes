# STES Licensing and Activation System — Repository Audit and Architecture Design

Act as a senior software architect, security engineer, backend engineer and desktop application engineer.

We are planning a modern, production-grade subscription licensing and activation platform for **Smart Trade ERP System (STES)**, developed by Novic Solution.

Your first responsibility is to inspect the existing STES repository, understand its actual architecture and implementation, and produce a detailed technical design for integrating the licensing system.

**IMPORTANT: This task is an audit and architecture-design phase. Do not implement the licensing system yet.**

## 1. Product and business decisions

The following decisions are confirmed and must guide your design:

- Licence model: Subscription only.
- Free trial: 30 days.
- Customer account: Optional. Customers can activate through an account or licence code.
- Device licensing: Individual device licensing. Each computer requires its own activation and subscription entitlement.
- Offline verification: Extended offline operation. STES must continue operating without internet while its locally cached, signed entitlement remains valid.
- Product owner: Novic Solution.
- First supported product: Smart Trade ERP System (STES).

Do not introduce perpetual licences as an alternative. This product uses subscription licensing.

## 2. Fundamental architectural principle

STES is an offline-first retail and wholesale ERP system.

The licensing service must NOT become a dependency for normal business operations every time the application starts or a transaction is processed.

A previously activated device must be capable of verifying its licence locally and continuing legitimate operations offline within its signed entitlement period.

The following responsibilities must remain separate:

**Novic Licence Management Platform**
- Customers and businesses.
- Subscription plans.
- Subscription lifecycle.
- Trial eligibility and issuance.
- Device registrations.
- Licence issuance and revocation.
- Signed entitlement generation.
- Payment verification.
- Licence administration.

**STES Desktop Application**
- First-launch activation.
- Local licence verification.
- Device identity.
- Secure entitlement storage.
- Subscription and trial status display.
- Enforcement of licensed functionality.
- Business onboarding and normal ERP operations.

**STES Local Server**
- Authoritative LAN business database.
- Client authentication.
- Device licence verification.
- Business API access control.
- Enforcement of authorised device access.

Do not combine the central licensing database with the customer's local STES business database.

## 3. First: inspect the actual repository

Before recommending implementation changes, inspect the repository thoroughly.

Identify:

- Actual desktop application architecture.
- Frontend framework and version.
- Backend framework and version.
- Existing authentication and authorisation mechanisms.
- Existing database and migration system.
- Existing application settings and configuration.
- Existing device identification or machine-code functionality.
- Existing licensing or activation implementation.
- Existing installer and packaging configuration.
- Existing Windows deployment process.
- Existing standalone and LAN deployment architecture.
- Existing server/client authentication.
- Existing secure-storage mechanisms.
- Existing application update mechanism.
- Existing testing infrastructure.

Inspect relevant source code, configuration, documentation, dependencies, migrations and tests.

Do not assume that previous descriptions of the project are fully accurate. The current repository is the source of truth.

Do not create duplicate modules, database tables, services or configuration systems when an equivalent implementation already exists.

## 4. Required licensing architecture

Design a separate, reusable Novic Solution licensing platform.

Recommended technology direction, subject to repository and deployment findings:

- Backend: Python and FastAPI.
- Central database: PostgreSQL.
- Administration portal: React, TypeScript and Tailwind.
- Customer portal: React and TypeScript.
- Digital signatures: Ed25519.
- Desktop integration: Existing STES backend.
- Secure local storage: Windows DPAPI, with TPM-backed protection where supported.
- Communication: HTTPS.

Do not introduce these technologies blindly. Identify existing compatibility requirements and justify any proposed additions.

The platform should support:

1. Customer registration and management.
2. Business registration and management.
3. STES product and edition management.
4. Subscription plan management.
5. Subscription issuance and renewal.
6. Thirty-day trial management.
7. Individual device registration and activation.
8. Licence-code activation.
9. Optional account-based activation.
10. Offline activation request and response.
11. Signed entitlement generation and verification.
12. Device deactivation and replacement.
13. Subscription suspension and revocation.
14. Payment verification.
15. Licence audit logs.
16. Customer and administrator portals.

## 5. Customer activation workflows

Design two independent activation journeys.

### A. Account-based activation

1. Customer signs in or creates a Novic Solution account.
2. Customer selects the business and applicable STES subscription.
3. Customer selects an available device entitlement.
4. STES registers the computer.
5. The licensing service issues a signed device entitlement.
6. STES verifies and securely stores the entitlement.
7. Customer proceeds to business onboarding.

### B. Licence-code activation

1. Customer receives a licence code from Novic Solution.
2. Customer enters the code in STES.
3. STES contacts the licensing API.
4. Licensing API validates the code and its status.
5. Device registration is performed.
6. Licensing API issues a signed entitlement.
7. STES verifies and stores it locally.
8. Customer proceeds to business onboarding.

Account creation must remain optional.

Accountless customers must still have internal customer and business records on the licensing backend, with secure recovery procedures.

### C. Thirty-day trial

Design the trial process with these requirements:

- Trial starts on first successful activation.
- Duration is 30 calendar days.
- Trial is represented by a signed entitlement.
- Trial issuance is recorded centrally.
- Trial eligibility is checked against customer/business/device policy.
- Reinstalling STES must not reset the trial.
- Resetting application settings must not reset the trial.
- Changing Windows user accounts must not reset the trial.
- Trial-to-paid conversion must preserve business data.

Do not silently invent additional trial policies. Identify decisions that require administrator configuration.

## 6. Individual device licensing

Each computer must have its own device registration and entitlement.

Support:
- Standalone computers.
- LAN server computers.
- LAN client computers.
- Multiple computers under one business subscription account.

A business may purchase multiple individual device licences.

Design a secure device identity mechanism.

Evaluate:
- Cryptographic device key pairs.
- Windows-protected private key storage.
- TPM-backed keys when available.
- Stable hardware fingerprint as an additional signal.
- Device replacement.
- Hardware changes.
- Device deactivation.
- Reinstallation and reactivation.

Do not rely exclusively on MAC address, IP address, computer name or a single hardware serial number.

Explain how a LAN server verifies that client devices are individually authorised.

The server must not silently grant licences to unregistered devices.

## 7. Signed entitlement architecture

Use asymmetric signatures such as Ed25519.

- Private signing key remains on the secure licensing infrastructure.
- Public verification key is embedded in STES.
- Never include the private signing key in the installer, frontend, desktop executable, source repository or customer machine.
- Design signing-key protection and rotation.

An entitlement should contain, at minimum:

- Entitlement ID.
- Licence ID.
- Product ID.
- Customer ID.
- Business ID.
- Device ID.
- Device public-key binding.
- Edition.
- Subscription status.
- Issuance timestamp.
- Subscription expiry.
- Offline validity deadline.
- Device role.
- Permitted modules/features.
- Entitlement version or sequence.
- Issuer and signature metadata.

Use a canonical signed payload and define the exact signature-verification process.

Explain how STES detects:
- Modified entitlements.
- Invalid signatures.
- Wrong-device entitlements.
- Wrong-product entitlements.
- Expired entitlements.
- Replayed or outdated entitlements.
- Revoked entitlements when revocation information becomes available.
- Invalid validity windows.

## 8. Extended offline verification

Offline operation is essential.

Propose these initial configurable defaults for review:

- Offline entitlement validity: 30 days.
- Additional offline grace: 15 days.
- Online renewal: Periodic whenever connectivity is available.
- Connectivity failures: Retry with backoff.
- Offline warnings: Notify users before entitlement expiry.

These are proposed starting values, not immutable requirements.

Design a policy that distinguishes:

1. Active subscription.
2. Active trial.
3. Valid offline entitlement.
4. Connectivity-related offline grace.
5. Payment grace.
6. Expired subscription.
7. Suspended licence.
8. Revoked licence.

Do not confuse an internet outage with subscription expiry.

Explain secure local timestamp handling, signed server-time anchors and clock rollback detection.

A fully offline device cannot receive an immediate remote revocation. Explicitly document this limitation.

Define which operations remain available after final expiry.

Recommended behaviour:
- Historical records: Read-only access.
- Reports: Read-only access where permitted.
- Database backup: Allowed.
- Data export: Allowed.
- Licence renewal and reactivation: Allowed.
- New sales: Blocked.
- New purchases: Blocked.
- New payments and financial mutations: Blocked.
- Stock-changing operations: Blocked.

Do not delete or corrupt customer business data because a subscription expires.

## 9. Central licensing database design

Propose a proper relational schema.

Evaluate entities such as:

- customers
- customer_accounts
- businesses
- products
- editions
- subscription_plans
- subscriptions
- licences
- devices
- device_activations
- trial_records
- payments
- entitlement_history
- activation_requests
- revocation_records
- audit_logs

Define:
- Primary keys.
- Foreign keys.
- Unique constraints.
- Status fields.
- Indexes.
- Data retention.
- Tenant isolation.
- Transaction boundaries.

Avoid unnecessary duplication.

Explain how accountless customers are represented.

## 10. Licensing API design

Propose API endpoints and their responsibilities for:

- Customer and business registration.
- Account authentication.
- Licence-code validation.
- Trial eligibility and issuance.
- Device registration.
- Device activation.
- Entitlement retrieval.
- Entitlement renewal.
- Subscription renewal.
- Device deactivation.
- Device transfer.
- Licence suspension.
- Licence revocation.
- Payment verification.
- Activation history.
- Administrative licence issuance.

Include authentication, authorisation, idempotency, replay protection, rate limiting, audit logging and tenant isolation.

Never trust a subscription status, payment status, device count or licence expiry supplied by the desktop client.

## 11. Payment and subscription management

Design the payment layer using a provider abstraction.

Do not assume a specific payment provider has already been selected.

Payment activation must follow server-side verification:

1. Create payment transaction.
2. Receive provider notification.
3. Verify the transaction reference.
4. Verify amount and currency.
5. Confirm payment status.
6. Update subscription.
7. Issue updated signed entitlements.

Support authorised manual bank-transfer confirmation with an audit trail.

Do not activate subscriptions based solely on a browser redirect or frontend success message.

## 12. Novic Solution administration portal

Design the portal information architecture.

Required sections:

- Dashboard.
- Customers.
- Businesses.
- Products.
- Editions.
- Subscription plans.
- Subscriptions.
- Devices.
- Trial management.
- Activation requests.
- Licence issuance.
- Payments.
- Renewals.
- Audit logs.
- System settings.

Include the workflows for:
- Issuing subscriptions.
- Renewing subscriptions.
- Registering devices.
- Releasing device seats.
- Replacing computers.
- Suspending and revoking licences.
- Handling accountless customers.
- Reviewing trial activity.
- Reviewing offline activation requests.

A customer portal should also be designed but must remain optional.

## 13. Installer and first-launch experience

The Windows installer should install STES and required components without asking the customer for a licence code during installation.

Activation happens on first application launch.

Design the onboarding sequence:

1. Welcome.
2. Activate with licence code.
3. Sign in to an account.
4. Start 30-day trial.
5. Request offline activation.
6. Register device.
7. Set up business administrator.
8. Configure business.
9. Choose standalone or LAN deployment.
10. Enter STES dashboard.

Include recovery and support options.

Do not let users enter the normal business dashboard before activation and required initial setup are complete.

Do not block legitimate recovery actions such as licence support, backup restoration and data recovery.

## 14. Security and operational requirements

Review:

- Private-key security.
- Public-key verification.
- Secure device identity.
- Local entitlement storage.
- Windows installer signing.
- Secure application updates.
- HTTPS enforcement.
- Secret management.
- Database security.
- API authorisation.
- Payment verification.
- Audit logs.
- Backup and disaster recovery.
- Licensing-service availability.
- Abuse prevention.
- Rate limiting.
- Error handling.
- Privacy and data retention.

Never log activation codes, private keys, passwords or sensitive payment credentials.

Do not present obfuscation as a replacement for cryptographic security.

## 15. Required deliverables

Create these documentation files in the appropriate existing documentation location:

1. `LICENSING_REPOSITORY_AUDIT.md`
   - What exists now.
   - What is missing.
   - Existing reusable code.
   - Dependencies and compatibility.

2. `STES_LICENSING_ARCHITECTURE.md`
   - Complete proposed architecture.
   - Component responsibilities.
   - Data flow.
   - Deployment topology.

3. `LICENSING_DATABASE_DESIGN.md`
   - Entities.
   - Relationships.
   - Constraints.
   - Data lifecycle.

4. `LICENSING_API_SPECIFICATION.md`
   - Proposed endpoints.
   - Request/response contracts.
   - Security requirements.

5. `STES_ACTIVATION_UX_SPECIFICATION.md`
   - Installer behaviour.
   - First-launch journey.
   - Activation screens.
   - Error and recovery states.

6. `LICENCE_SECURITY_AND_OFFLINE_POLICY.md`
   - Cryptographic model.
   - Device identity.
   - Entitlement verification.
   - Offline policy.
   - Clock rollback and revocation limitations.

7. `LICENSING_IMPLEMENTATION_ROADMAP.md`
   - Ordered phases.
   - Dependencies.
   - Risks.
   - Testing requirements.
   - Acceptance criteria.

## 16. Strict implementation rules

- Do not implement the licensing platform yet.
- Do not modify existing business logic.
- Do not break the current POS, inventory, purchasing, finance, reports or database.
- Do not introduce fake licensing data into the production database.
- Do not assume functionality exists without inspecting its implementation.
- Do not create duplicate architecture.
- Do not replace the existing stack without a strong technical reason.
- Do not make internet access mandatory for normal offline ERP operation.
- Do not embed private signing keys in STES.
- Do not treat frontend-only licence restrictions as security.
- Do not make irreversible changes.

When repository inspection is complete, present a concise summary of findings, identify unresolved decisions, and provide the proposed architecture and implementation roadmap.

**Stop after producing the audit and design documents. Wait for approval before implementation.**
# STES — SOFTWARE ACTIVATION, LICENSE MANAGEMENT AND DEVICE AUTHORIZATION

Act as a senior software architect and software licensing/security engineer.

Implement a complete commercial activation and licensing system for STES.

The objective is to ensure that every STES installation requires a valid license before business operations can begin.

Do not implement only a frontend activation dialog. Build the complete licensing architecture, including license generation, validation, device registration, server/client authorization, expiration, renewal, revocation and offline activation.

Preserve the existing STES architecture and functionality.

## 1. LICENSING ADMINISTRATION

Create a secure licensing administration capability for the software owner.

The software owner must be able to:

- Generate activation keys.
- Create and manage license plans.
- Assign a license to a customer or business.
- Set license start and expiry dates.
- Set the permitted number of servers and client devices.
- Select the licensed product edition.
- Enable or disable licensed modules.
- View activation history.
- View registered devices.
- Revoke a device.
- Transfer a license to a replacement device.
- Suspend or revoke a license.
- Renew an expired license.
- Extend an existing license.
- Generate an offline activation file.

Do not expose software-owner administration privileges to ordinary STES business users.

## 2. LICENSE PLANS

Support configurable plans:

- Trial.
- Monthly.
- Quarterly.
- Six-month.
- Annual.
- Perpetual.

Support configurable product editions:

- Starter.
- Professional.
- Enterprise.

License duration and edition features must be controlled by licensing configuration, not hardcoded throughout the application.

A perpetual license has no scheduled expiry, but remains subject to its device and edition restrictions.

## 3. FIRST-RUN ACTIVATION

When STES is installed on a new device:

- Detect whether a valid license exists.
- If no valid license exists, show the activation screen.
- Prevent normal business operations until activation succeeds.
- Provide an activation-key entry field.
- Provide online and offline activation options.
- Show clear validation errors.
- Display the activated edition and expiry date after successful activation.

Do not confuse employee login with software activation. These are separate security processes.

## 4. DEVICE REGISTRATION

Create a device registration system.

Each activation should register a stable device identity.

Use a carefully designed hardware fingerprint that does not depend solely on a MAC address or a single hardware component.

Consider Windows hardware changes and legitimate device repairs.

Store:
- Device ID.
- Device name.
- Device fingerprint.
- License ID.
- Activation date.
- Last successful validation.
- Device role: server or client.
- Activation status.

Provide a secure device replacement and deactivation process.

Do not allow unauthorized users to reset device registration.

## 5. SERVER AND CLIENT LICENSING

STES supports standalone and LAN deployments.

Implement separate authorization rules.

### Standalone

A standalone workstation uses its authorized local license and local business database.

### LAN server

The server holds the primary license and authoritative business database.

### LAN clients

Each client must be registered and authorized by the server.

The server must enforce:
- Maximum client-device count.
- Client activation status.
- License validity.
- Permitted edition features.
- Device revocation.
- Connection authorization.

A client must not bypass the license by calling the backend API directly.

Never rely only on frontend checks.

Do not count an employee login as a separate device license unless the commercial licensing model explicitly requires it.

## 6. ONLINE ACTIVATION

Design an online licensing service interface.

The application should send an activation request containing the activation key and device registration information.

The licensing service should validate:
- Key authenticity.
- License status.
- Expiration.
- Device allowance.
- Product edition.
- Activation limits.

Return a signed license entitlement.

Do not store a permanent plaintext activation secret in the desktop frontend.

## 7. OFFLINE ACTIVATION

Offline operation is a major STES requirement.

Support an offline activation process:

1. STES generates a device activation request file.
2. The customer transfers the request to the licensing administrator.
3. The licensing administrator generates a digitally signed license response file.
4. The customer imports the file into STES.
5. STES verifies the digital signature and device binding.
6. STES activates the installation.

Use asymmetric digital signatures.

The private signing key must remain outside the distributed application.

Only the public verification key should be embedded in the application.

Offline activation must not require an internet connection on the customer's computer.

## 8. LICENSE SECURITY

Implement:
- Signed license entitlements.
- Secure local license storage.
- Server-side authorization.
- API-level permission checks.
- Protection against simple license-file modification.
- Revocation support.
- Audit logs.
- Secure key management.
- Appropriate clock rollback detection.
- Graceful handling of unavailable licensing services.

Do not claim that a desktop-only application can be completely protected against sophisticated reverse engineering or hardware tampering.

Design practical protection without compromising legitimate offline operation.

## 9. EXPIRATION AND RENEWAL

Implement configurable expiration notifications.

Recommended defaults:
- 30 days before expiry.
- 7 days before expiry.
- 1 day before expiry.

Support a configurable grace period, initially 7 days.

After the grace period, expired licenses should restrict new business-changing operations.

Continue to permit appropriate access to:
- Historical transactions.
- Business reports.
- Existing records.
- Data export.
- Backup and recovery.

Never delete or destroy customer business data because a license expires.

Renewal should restore permitted operations after successful validation.

Perpetual licenses must not receive scheduled expiration restrictions.

## 10. LICENSE MANAGEMENT SCREEN

Create a professional license screen displaying:

- Licensed business.
- Product edition.
- License type.
- Activation status.
- Activation date.
- Expiration date.
- Days remaining.
- Maximum server count.
- Maximum client count.
- Registered devices.
- Renewal status.

Include relevant actions:
- Activate.
- Import offline license.
- Renew.
- Deactivate device.
- Transfer device.
- View license details.

Only show actions permitted to the current administrator.

## 11. DATABASE AND ARCHITECTURE

Inspect the existing database architecture before creating models.

Create appropriate models and migrations for:
- Licenses.
- License plans.
- Activation keys.
- Registered devices.
- Activation history.
- License events.
- Renewal history.

Avoid storing unnecessary sensitive information.

Keep licensing logic isolated in well-defined backend services.

Ensure the application can operate offline using a valid signed license.

## 12. TESTING

Test:
1. New installation without a license.
2. Valid activation key.
3. Invalid activation key.
4. Expired license.
5. Revoked license.
6. Trial expiration.
7. Annual license.
8. Perpetual license.
9. Device limit reached.
10. Unauthorized client connection.
11. Authorized server and client connection.
12. Device replacement.
13. Offline activation.
14. Modified or invalid license file.
15. Clock rollback behavior.
16. Renewal.
17. Grace-period behavior.
18. Application restart without internet.
19. Server restart.
20. Business data preservation after expiry.

Test both backend authorization and frontend behavior.

## 13. DOCUMENTATION

Create:

- docs/licensing/LICENSE_ARCHITECTURE.md
- docs/licensing/ACTIVATION_WORKFLOW.md
- docs/licensing/OFFLINE_ACTIVATION.md
- docs/licensing/DEVICE_MANAGEMENT.md
- docs/licensing/LICENSE_SECURITY.md

Explain how the software owner will generate, issue, renew, revoke and transfer licenses.

## 14. IMPLEMENTATION PROCESS

First inspect the existing repository and identify whether any licensing functionality already exists.

Report the architecture and implementation plan before making major changes.

Implement incrementally without unnecessarily rewriting existing modules.

Do not report completion based only on a successful frontend build.

Provide actual tests and identify any external licensing service that remains to be deployed.

The final objective is a secure, commercially manageable STES licensing system that supports standalone installations and LAN server/client deployments while preserving offline-first operation.
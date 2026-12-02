# STES Activation & First-Launch UX Specification

---

## 1. Windows Installer Behaviour (NSIS / MSI)
- The NSIS `.exe` and MSI `.msi` installers **must not** prompt for a licence key, Novic account, or payment during installation.
- The installer places the STES binary, bundled backend sidecar, and WebView2 bootstrapper, then finishes cleanly.

---

## 2. First-Launch Onboarding Sequence (Frontend + Backend Gate)

In `apps/desktop/src/main.tsx`, an `ActivationGate` wraps `DeploymentGate` → `AuthGate` → `App`:

```
Launch STES
  ├── Has valid local entitlement?
  │     ├── YES -> DeploymentGate -> AuthGate -> Dashboard
  │     └── NO  -> Activation & Onboarding Wizard:
  │           1. Welcome to STES (Novic Solution)
  │           2. Choose Activation Path:
  │                [A] Enter Licence Code
  │                [B] Sign in to Novic Account -> Select Business & Subscription
  │                [C] Start 30-Day Free Trial (1 click)
  │                [D] Offline Activation (Export .stes-req / Import .stes-lic)
  │           3. Automatic Device Registration + Signed Entitlement Verification
  │           4. Deployment Setup (Standalone / LAN Server / LAN Client)
  │           5. Business Admin & Shop Profile Setup (if Standalone/Server)
  │           6. Enter STES Dashboard
```

---

## 3. Recovery & Support Accessibility
- Even before activation or after subscription expiry, the user **always** has access to:
  - **Restore Database Backup** (connects to existing backup/restore endpoints in `system.py` so hardware migration never locks out recovery).
  - **Export / Download Backup** (save `.db` to USB).
  - **Device Support Info** (displays `device_id` and `fingerprint_hash` prefix for Novic support, never raw private keys).
  - **Renew / Reactivate Licence** (enter new code, refresh online, or import `.stes-lic`).

---

## 4. In-App Subscription & Offline Status Indicators
- **Trial Banner:** `"30-Day Trial · X days remaining"` with a direct `"Activate Licence"` button.
- **Offline Expiry Warning:** Shown 7 days before `offline_valid_until` (`"Offline verification expires in X days — connect briefly to internet to renew"`).
- **Expired / Suspended / Revoked Banner:** Clearly explains the exact reason (e.g., *"Subscription expired"* vs *"Offline grace ended — connect to internet"* vs *"Licence suspended"*) and switches POS/Inventory/Finance mutations to **Read-Only Mode** with clear disabled tooltips.

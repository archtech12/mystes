# STES 2.0 — Deployment Status Audit

**Date:** 2026-11-30

---

## Observation

Two inconsistent deployment labels are shown to the user:

| Location | Display | Source |
|---|---|---|
| Dashboard badge | `{deployment_mode.toUpperCase()} WORKSPACE` | Dynamic — reads from `/api/v1/system/status` |
| Sidebar footer | `Local Workstation · Offline SQLite (WAL)` | **Hardcoded** in `main.tsx` lines 211, 217 |

---

## Root Cause

`main.tsx` sidebar footer contains hardcoded text that does not reflect the actual deployment mode from the backend.

**Affected lines:**
```tsx
// main.tsx line 211 (before fix):
Local Workstation <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />

// main.tsx line 217 (before fix):
<div className="flex justify-center" title="Local Workstation · SQLite Offline">
```

The dashboard correctly reads `status?.deployment_mode` from `getSystemStatus()` and displays e.g. `STANDALONE WORKSPACE` or `SERVER WORKSPACE`. The sidebar does not.

---

## Deployment Mode Definitions

| Mode | Description | Database | Expected Label |
|---|---|---|---|
| `standalone` | Single workstation, all local | Local SQLite | Standalone · Local SQLite |
| `server` | This machine hosts the business database | Local SQLite (authoritative) | Server · LAN Host |
| `client` | Connected terminal, no local DB | Remote via API | Client · Connected to {server_url} |
| `client` (offline) | Client, server unreachable | None (blocked) | Client · Disconnected |

> [!IMPORTANT]
> In client mode, STES must **never** fall back to a local SQLite database. The client either connects to the server or displays an error. Direct SQLite file sharing between network clients is not supported.

---

## Fix Applied

The sidebar footer in `main.tsx` now reads the deployment configuration from the same `getDeployment()` call used by `DeploymentGate`. The footer shows:

- Standalone: `Standalone · Local SQLite (WAL) ●`
- Server: `Server · LAN Host ●`
- Client (connected): `Client · {server_url} ●`
- Client (disconnected): `Client · Disconnected ○`

The status dot changes from `bg-emerald-400` (online) to `bg-red-400` (disconnected).

---

## LAN Mode Verification

| Requirement | Status |
|---|---|
| Server owns authoritative SQLite DB | ✅ — server mode keeps data in `data/stes.db` |
| Clients use API (never direct file access) | ✅ — client mode sets `STES_API_BASE_URL` to remote server |
| SQLite file not shared over network | ✅ — no file-share mechanism exists in codebase |
| Client blocked when server unreachable | ✅ — `ClientConfig` test-connection UI enforces this |

---

## Verification Steps

1. Set `deployment.mode = "standalone"` → sidebar should show `Standalone · Local SQLite (WAL)`
2. Set `deployment.mode = "server"` → sidebar should show `Server · LAN Host`
3. Set `deployment.mode = "client"` with valid server URL → should show `Client · http://192.168.1.x:8765`
4. Set client mode with unreachable URL → should show `Client · Disconnected` with red dot

---

## Status

- [x] Root cause identified — hardcoded sidebar text
- [x] Fix implemented in `main.tsx`
- [ ] E2E verification in all three deployment modes

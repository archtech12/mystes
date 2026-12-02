# STES 2.0 Mobile App — Architecture & Deployment Guide

## 1. Purpose
**STES Mobile** is an Android & iOS companion app (built with **Expo / React Native + TypeScript**) for:
1. **Shop Owners / Managers:** Live sales totals, cashbook balance, and low-stock alerts over shop Wi-Fi (or secure tunnel).
2. **Floor Staff / Cashiers:** Mobile stock lookup, price check, barcode scanning, and mobile POS checkout synced in real time to the shop's **STES 2.0 Server PC**.

---

## 2. How STES Mobile Connects to STES 2.0
STES Mobile uses the **exact same REST API** as STES Desktop Client mode (`/api/v1`):
- **Server URL:** `http://<SHOP-SERVER-LAN-IP>:8765/api/v1`
- **Terminal Auth Header:** `X-STES-Terminal: <server_pairing_token>` (configured in STES Desktop → Settings → Deployment & LAN Server Control)
- **Staff Auth Header:** `X-STES-User-Token: <session_token>` (via `POST /api/v1/auth/pin-login` or `/auth/login`)

Because all business data stays on the shop's Server PC, **no duplicate mobile database** is required.

---

## 3. Recommended Hosting Split for Nurix Website & Portal (Vercel / Netlify)
- **Frontend (Vercel / Netlify):** Host the static corporate website & portal UI (`apps/licensing-portal/static/` or a future Next.js/Vite frontend) with `API_BASE_URL` pointing to your backend.
- **Backend API + Database (Render / Railway / Fly.io / VPS):** Host `apps/licensing-portal/main.py` with **PostgreSQL** (`DATABASE_URL`) and environment secrets (`NURIX_PORTAL_PASSWORD`, `NURIX_PORTAL_SECRET`, `PAYSTACK_SECRET_KEY`, `NURIX_PRIV_KEY_PATH`). *Note: Vercel/Netlify serverless functions cannot persist a local SQLite `portal.db` file across requests.*

---

## 4. Mobile App Build Phases
- **Phase M1 (Scaffolded Now):** Expo TypeScript app (`apps/mobile`) with LAN Server Pairing, Employee PIN Login, Live Owner Dashboard, Stock Lookup, and Mobile POS Cart.
- **Phase M2:** Camera barcode scanning (`expo-camera`) & Bluetooth thermal receipt printing (`ESC/POS`).
- **Phase M3:** Offline queue for spotty Wi-Fi + Android APK/AAB build via EAS (`eas build -p android`).

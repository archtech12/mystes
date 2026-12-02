# STES 2.0

Smart Trade ERP System is an offline-first desktop business application for Nigerian retail and wholesale businesses.

## Phase 1 status

This repository contains the Phase 1 foundation:

- React, TypeScript and Vite desktop UI shell
- Tauri 2 configuration for Windows packaging
- FastAPI local sidecar API
- SQLite database, SQLAlchemy models and Alembic migrations
- configuration, structured logging, health endpoint and basic tests

The desktop shell is designed to run either as a standalone installation, a LAN server, or a LAN client. The deployment role is configuration, not a separate product. Tauri packaging cannot be verified on this machine until Rust is installed.

## Development

Prerequisites: Node.js 20+, Python 3.11+ (3.12 recommended), and Rust for Tauri builds.

```powershell
cd apps/backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload
```

In a second shell:

```powershell
cd ../../apps/desktop
npm install
npm run dev
```

For the Tauri desktop window, install Rust then run `npm run tauri:dev` from `apps/desktop`.

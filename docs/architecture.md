# STES 2.0 Architecture

## Guiding decision

STES is one application with selectable deployment roles: `standalone`, `server`, and `client`. Business rules live only in the Python backend. In standalone and server modes, the managed local backend owns SQLite; in client mode, the desktop UI calls the configured shop-server API. A client never opens a database file across the network.

## Phase 1 boundaries

The backend provides configuration, health reporting, database lifecycle and a migration-ready persistence layer. The frontend provides the application shell and API-health visibility. Domain modules (catalogue, POS, finance, AI) are deliberately deferred until their transaction rules can be implemented and tested.

## Layers

```
React UI -> typed API client -> FastAPI routers -> services -> repositories/models -> SQLite
             (client role points to LAN server)                     ^
Tauri shell -> managed local FastAPI sidecar (standalone/server) ---|
```

- **Presentation:** React components and Zustand UI state only.
- **API:** FastAPI routes validate Pydantic request/response schemas.
- **Domain services:** future authoritative stock, sale, payment and audit rules.
- **Persistence:** SQLAlchemy sessions and Alembic migrations.
- **Deployment:** a persisted, validated deployment configuration is a backend-owned first-class setting. Standalone and server roles own SQLite through the backend only; client role does not initialise or access a local business database and uses a configured shop-server API.

## Deployment safety (Phase 3)

The first launch wizard records an explicit role and validates LAN ports and client URLs. Server binding remains local by default; an authorised server configuration must opt in to a private LAN interface. Client connection checks verify server reachability and validate the terminal pairing token (`X-STES-Terminal`) against the server's verification endpoint. Client requests report `connected`, `disconnected`, or `timeout`; failed client requests fail cleanly without falling back to a local database. Server-protected business endpoints require a verified pairing token in server mode, while standalone mode operates locally without tokens.

## Safety and evolution

Passwords will be hashed server-side, permissions enforced in API services, and money represented as integer minor units or fixed decimal values. Future PostgreSQL support is isolated behind SQLAlchemy configuration. AI services will be backend-owned provider adapters and never execute financial mutations directly.

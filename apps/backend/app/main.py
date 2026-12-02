import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from alembic.config import Config
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from alembic import command
from app.api.routes.auth import router as auth_router
from app.api.routes.customers import router as customers_router
from app.api.routes.deployment import router as deployment_router
from app.api.routes.finance import router as finance_router
from app.api.routes.health import router as health_router
from app.api.routes.inventory import router as inventory_router
from app.api.routes.licensing import router as licensing_router
from app.api.routes.pos import router as pos_router
from app.api.routes.reports import router as reports_router
from app.api.routes.smart_capture import router as smart_capture_router
from app.api.routes.system import router as system_router
from app.core.config import DeploymentMode, get_settings
from app.core.deployment import load_deployment
from app.database.session import _ensure_sqlite_parent

settings = get_settings()
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)


def run_startup_migrations() -> None:
    """Apply pending Alembic migrations on startup for standalone and server modes."""
    if load_deployment().mode is DeploymentMode.CLIENT:
        return
    _ensure_sqlite_parent(settings.database_url)
    meipass = getattr(sys, "_MEIPASS", None)
    backend_dir = Path(meipass) if meipass else Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", settings.database_url)
    command.upgrade(alembic_cfg, "head")
    logger.info("Database migrations verified at head.")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    run_startup_migrations()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health_router, prefix="/api/v1")
app.include_router(licensing_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(deployment_router, prefix="/api/v1")
app.include_router(system_router, prefix="/api/v1")
app.include_router(inventory_router, prefix="/api/v1")
app.include_router(pos_router, prefix="/api/v1")
app.include_router(smart_capture_router, prefix="/api/v1")
app.include_router(finance_router, prefix="/api/v1")
app.include_router(customers_router, prefix="/api/v1")
app.include_router(reports_router, prefix="/api/v1")

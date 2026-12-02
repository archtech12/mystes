from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.deployment import load_deployment
from app.database.session import get_db

router = APIRouter(tags=["system"])


class HealthResponse(BaseModel):
    status: str
    deployment_mode: str
    database: str


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    db.execute(text("SELECT 1"))
    return HealthResponse(status="ok", deployment_mode=load_deployment().mode, database="connected")

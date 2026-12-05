"""Local device activation, 30-day trial, and online/offline .stes-req/.stes-lic endpoints."""

import os

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.auth import require_local_request
from app.core.licensing import (
    LicenceStatus,
    activate_with_signed_entitlement,
    export_activation_request,
    get_licence_status,
    start_local_trial,
)

router = APIRouter(
    prefix="/licensing",
    tags=["licensing"],
    dependencies=[Depends(require_local_request)],
)


class ActivateEnvelopeRequest(BaseModel):
    entitlement: dict
    signature: str
    server_time: str | None = None


@router.get("/status", response_model=LicenceStatus)
def licensing_status() -> LicenceStatus:
    return get_licence_status()


@router.post("/trial", response_model=LicenceStatus)
def start_trial() -> LicenceStatus:
    try:
        return start_local_trial()
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.get("/offline-request")
def offline_activation_request() -> dict:
    return export_activation_request()


class ActivateOnlineRequest(BaseModel):
    licence_code: str = Field(..., min_length=4)
    portal_url: str | None = None


@router.post("/activate-offline", response_model=LicenceStatus)
def activate_offline(payload: ActivateEnvelopeRequest) -> LicenceStatus:
    try:
        return activate_with_signed_entitlement(payload.model_dump())
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err


@router.post("/activate-online", response_model=LicenceStatus)
def activate_online(payload: ActivateOnlineRequest) -> LicenceStatus:
    base_url = (
        payload.portal_url
        or os.environ.get("NURIX_PORTAL_URL")
        or "https://api.nurixsolutions.com"
    ).rstrip("/")
    req_data = export_activation_request()
    try:
        resp = httpx.post(
            f"{base_url}/api/licensing/v1/activations",
            json={
                "product_code": "STES",
                "licence_code": payload.licence_code.strip().upper(),
                "device": {
                    "device_pubkey": req_data["device_pubkey"],
                    "fingerprint_hash": req_data.get("fingerprint_hash", ""),
                    "hostname_label": req_data.get("hostname_label", ""),
                    "device_role": req_data.get("device_role", "STANDALONE"),
                },
            },
            timeout=15.0,
        )
    except httpx.HTTPError as err:
        raise HTTPException(
            status_code=503,
            detail=f"Cannot reach Nurix Licensing Portal at {base_url}. Use offline .stes-lic activation instead.",
        ) from err

    body = resp.json() if resp.content else {}
    if resp.status_code >= 400:
        raise HTTPException(status_code=resp.status_code, detail=body.get("detail") or "Online activation failed.")

    try:
        return activate_with_signed_entitlement(body)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

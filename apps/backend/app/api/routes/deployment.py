import secrets
import socket

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel

from app.core.auth import require_local_request
from app.core.config import DeploymentMode
from app.core.deployment import DeploymentConfiguration, load_deployment, save_deployment

router = APIRouter(prefix="/deployment", tags=["deployment"])


class ConnectionResult(BaseModel):
    status: str
    detail: str


class TerminalVerification(BaseModel):
    status: str


def public_configuration(configuration: DeploymentConfiguration) -> DeploymentConfiguration:
    return configuration.model_copy(
        update={"server_pairing_token": None, "client_pairing_token": None}
    )


@router.get(
    "",
    response_model=DeploymentConfiguration,
    dependencies=[Depends(require_local_request)],
)
def get_deployment() -> DeploymentConfiguration:
    return public_configuration(load_deployment())


@router.put(
    "",
    response_model=DeploymentConfiguration,
    dependencies=[Depends(require_local_request)],
)
def update_deployment(configuration: DeploymentConfiguration) -> DeploymentConfiguration:
    try:
        return public_configuration(save_deployment(configuration))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get(
    "/server-addresses",
    response_model=list[str],
    dependencies=[Depends(require_local_request)],
)
def server_addresses() -> list[str]:
    addresses = {"127.0.0.1"}
    try:
        addresses.update(socket.gethostbyname_ex(socket.gethostname())[2])
    except socket.gaierror:
        pass
    return sorted(addresses)


@router.post(
    "/test-connection",
    response_model=ConnectionResult,
    dependencies=[Depends(require_local_request)],
)
def test_connection(configuration: DeploymentConfiguration) -> ConnectionResult:
    if configuration.mode is not DeploymentMode.CLIENT or not configuration.client_server_url:
        raise HTTPException(
            status_code=422, detail="Client mode and a server address are required."
        )
    try:
        response = httpx.get(f"{configuration.client_server_url}/api/v1/health", timeout=3.0)
        response.raise_for_status()
    except httpx.TimeoutException:
        return ConnectionResult(
            status="timeout", detail="The shop server did not respond within 3 seconds."
        )
    except httpx.HTTPError:
        return ConnectionResult(
            status="disconnected", detail="Unable to reach a valid STES shop server."
        )

    if configuration.client_pairing_token:
        try:
            auth_response = httpx.get(
                f"{configuration.client_server_url}/api/v1/deployment/terminal/verify",
                headers={"X-STES-Terminal": configuration.client_pairing_token},
                timeout=3.0,
            )
            if auth_response.status_code == 401:
                return ConnectionResult(
                    status="disconnected",
                    detail="Shop server reachable, but the terminal pairing token is invalid.",
                )
            auth_response.raise_for_status()
        except httpx.TimeoutException:
            return ConnectionResult(
                status="timeout", detail="The shop server timed out verifying the terminal token."
            )
        except httpx.HTTPError:
            return ConnectionResult(
                status="disconnected",
                detail="Failed to verify terminal authorization with the shop server.",
            )
        return ConnectionResult(
            status="connected", detail="Connected and authorised with the STES shop server."
        )

    return ConnectionResult(
        status="connected", detail="Connected to the STES shop server (pairing token not verified)."
    )


@router.get("/local-token")
def get_local_token(request: Request) -> dict[str, str | None]:
    configuration = load_deployment()
    if configuration.mode is not DeploymentMode.SERVER:
        return {"token": None}
    client_host = request.client.host if request.client else None
    if client_host not in ("127.0.0.1", "::1", "localhost"):
        raise HTTPException(
            status_code=403,
            detail="Local terminal token is only accessible from localhost.",
        )
    return {"token": configuration.server_pairing_token}


@router.post("/rotate-token")
def rotate_pairing_token(request: Request) -> dict[str, str]:
    client_host = request.client.host if request.client else None
    if client_host not in ("127.0.0.1", "::1", "localhost"):
        raise HTTPException(
            status_code=403,
            detail="Pairing token rotation is only allowed from the server machine.",
        )
    configuration = load_deployment()
    if configuration.mode is not DeploymentMode.SERVER:
        raise HTTPException(
            status_code=400,
            detail="Enable Server mode before rotating the pairing token.",
        )
    configuration.server_pairing_token = secrets.token_urlsafe(32)
    save_deployment(configuration)
    return {"token": configuration.server_pairing_token}


@router.get("/terminal/verify", response_model=TerminalVerification)
def verify_terminal(x_stes_terminal: str | None = Header(default=None)) -> TerminalVerification:
    configuration = load_deployment()
    if configuration.mode is not DeploymentMode.SERVER:
        raise HTTPException(
            status_code=403, detail="Terminal verification is available only on a shop server."
        )
    if not configuration.server_pairing_token or not secrets.compare_digest(
        configuration.server_pairing_token, x_stes_terminal or ""
    ):
        raise HTTPException(status_code=401, detail="Terminal is not authorised.")
    return TerminalVerification(status="authorised")

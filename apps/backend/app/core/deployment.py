import ipaddress
import secrets
from pathlib import Path

from pydantic import BaseModel, Field, HttpUrl, field_validator

from app.core.config import DeploymentMode


class DeploymentConfiguration(BaseModel):
    configured: bool = False
    mode: DeploymentMode = DeploymentMode.STANDALONE
    server_host: str = "127.0.0.1"
    server_port: int = Field(default=8765, ge=1024, le=65535)
    client_server_url: str | None = None
    server_pairing_token: str | None = None
    client_pairing_token: str | None = None

    @field_validator("server_host")
    @classmethod
    def validate_server_host(cls, value: str) -> str:
        if value == "localhost":
            return value
        try:
            address = ipaddress.ip_address(value)
        except ValueError as error:
            raise ValueError("Server interface must be a local IP address.") from error
        if not (address.is_loopback or address.is_private):
            raise ValueError("Server interface must be loopback or a private LAN address.")
        return value

    @field_validator("client_server_url")
    @classmethod
    def validate_client_url(cls, value: str | None) -> str | None:
        if value is None:
            return value
        url = HttpUrl(value)
        if url.scheme != "http":
            raise ValueError("Client server address must use http:// on the local network.")
        return str(url).rstrip("/")

    def validate_for_mode(self) -> "DeploymentConfiguration":
        if self.mode is DeploymentMode.CLIENT and not self.client_server_url:
            raise ValueError("A client requires a shop-server address.")
        if self.mode is not DeploymentMode.SERVER and self.server_host not in {
            "127.0.0.1",
            "localhost",
        }:
            raise ValueError("Only server mode may listen on a LAN address.")
        return self


def config_path() -> Path:
    import os
    from app.core.config import default_data_dir

    if "STES_DEPLOYMENT_CONFIG" in os.environ:
        return Path(os.environ["STES_DEPLOYMENT_CONFIG"])
    return default_data_dir() / "deployment.json"


def load_deployment() -> DeploymentConfiguration:
    path = config_path()
    if not path.exists():
        return DeploymentConfiguration()
    return DeploymentConfiguration.model_validate_json(path.read_text(encoding="utf-8"))


def save_deployment(configuration: DeploymentConfiguration) -> DeploymentConfiguration:
    configuration.validate_for_mode()
    configuration.configured = True
    if configuration.mode is DeploymentMode.SERVER and not configuration.server_pairing_token:
        configuration.server_pairing_token = secrets.token_urlsafe(32)
    path = config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(configuration.model_dump_json(indent=2), encoding="utf-8")
    return configuration

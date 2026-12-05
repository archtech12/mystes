"""How the shop PC exposes STES on the local network."""

import os
import subprocess
import sys

from app.core.config import DeploymentMode
from app.core.deployment import DeploymentConfiguration


def listen_host(configuration: DeploymentConfiguration) -> str:
    """Address uvicorn should bind.

    Server mode listens on every interface. Binding only the LAN address
    blocks this PC from http://127.0.0.1, and binding only 127.0.0.1 makes
    the address in the phone QR unreachable.
    """
    if configuration.mode is DeploymentMode.SERVER:
        return "0.0.0.0"
    return "127.0.0.1"


def allow_lan_firewall(configuration: DeploymentConfiguration) -> None:
    """Allow inbound shop Wi-Fi to the API port. Failure must not stop startup."""
    if sys.platform != "win32" or configuration.mode is not DeploymentMode.SERVER:
        return
    if os.environ.get("PYTEST_CURRENT_TEST") or os.environ.get("STES_SKIP_FIREWALL") == "1":
        return
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    subprocess.run(
        [
            "netsh",
            "advfirewall",
            "firewall",
            "add",
            "rule",
            f"name=STES LAN {configuration.server_port}",
            "dir=in",
            "action=allow",
            "protocol=TCP",
            f"localport={configuration.server_port}",
            "profile=private,domain",
        ],
        capture_output=True,
        check=False,
        creationflags=flags,
    )

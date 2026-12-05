"""Standalone PyInstaller entrypoint for the STES 2.0 backend sidecar."""

import os
import sys
from pathlib import Path


def _ensure_stdio() -> None:
    """PyInstaller --noconsole sets stdout/stderr to None; uvicorn logging requires streams."""
    if sys.stdout is None or sys.stderr is None:
        log_dir = Path(os.environ.get("PROGRAMDATA", os.path.expanduser("~"))) / "STES" / "logs"
        try:
            log_dir.mkdir(parents=True, exist_ok=True)
            log_path = log_dir / "sidecar.log"
            stream = open(log_path, "a", encoding="utf-8", buffering=1)  # noqa: SIM115
        except OSError:
            stream = open(os.devnull, "w", encoding="utf-8")  # noqa: SIM115
        if sys.stdout is None:
            sys.stdout = stream
        if sys.stderr is None:
            sys.stderr = stream


_ensure_stdio()

import uvicorn

from app.core.deployment import load_deployment
from app.core.lan import listen_host
from app.main import app


def main() -> None:
    cfg = load_deployment()
    host = listen_host(cfg)
    port = cfg.server_port or 8765
    uvicorn.run(app, host=host, port=port, log_level="info", use_colors=False)


if __name__ == "__main__":
    main()

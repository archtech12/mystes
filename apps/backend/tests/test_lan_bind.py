from app.core.deployment import DeploymentConfiguration
from app.core.lan import listen_host


def test_server_mode_listens_on_every_interface() -> None:
    configuration = DeploymentConfiguration(mode="server", server_host="192.168.1.68", server_port=8765)
    assert listen_host(configuration) == "0.0.0.0"


def test_standalone_stays_on_localhost() -> None:
    configuration = DeploymentConfiguration(mode="standalone", server_host="127.0.0.1", server_port=8765)
    assert listen_host(configuration) == "127.0.0.1"

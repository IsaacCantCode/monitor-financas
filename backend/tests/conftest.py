import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client() -> TestClient:
    """TestClient para testes não-autenticados."""
    return TestClient(app)


def _register_and_login(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    """
    Regista e faz login num TestClient, mantendo cookies na sessão.
    Devolve o mesmo client para uso em cadeia.
    """
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, f"Login falhou para {email}: {res.text}"
    return client
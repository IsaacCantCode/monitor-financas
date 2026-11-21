"""Testes de gestão de perfil: alterar password."""

import pytest
from fastapi.testclient import TestClient

from tests.conftest import unique_email


def _login_client(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    """Regista e faz login, devolve client com cookies."""
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200
    return client


def test_update_password_success(client: TestClient):
    """PUT /api/auth/password com old correcta -> 204, login com nova funciona."""
    email = unique_email("profile")
    client = _login_client(client, email, "oldpass123")

    # Update password
    resp = client.put(
        "/api/auth/password",
        json={"old_password": "oldpass123", "new_password": "newpass123"},
    )
    assert resp.status_code == 204

    # Login with new password should work (fresh client)
    new_client = TestClient(client.app)
    login_resp = new_client.post(
        "/api/auth/login",
        data={"username": email, "password": "newpass123"},
    )
    assert login_resp.status_code == 200
    assert "access_token" in login_resp.json()


def test_update_password_wrong_old(client: TestClient):
    """Wrong old_password -> 401."""
    email = unique_email("wrongold")
    client = _login_client(client, email, "correctpass")

    resp = client.put(
        "/api/auth/password",
        json={"old_password": "wrongpass", "new_password": "newpass123"},
    )
    assert resp.status_code == 401
    assert "incorreta" in resp.json()["detail"].lower()


def test_update_password_short(client: TestClient):
    """new_password < 8 chars -> 422 (Pydantic validation)."""
    email = unique_email("shortnew")
    client = _login_client(client, email, "oldpass123")

    resp = client.put(
        "/api/auth/password",
        json={"old_password": "oldpass123", "new_password": "short"},
    )
    assert resp.status_code == 422


def test_update_password_requires_auth(client: TestClient):
    """Without cookie -> 401."""
    resp = client.put(
        "/api/auth/password",
        json={"old_password": "demo12345", "new_password": "newpass123"},
    )
    assert resp.status_code == 401


def test_update_password_other_user_isolation(client: TestClient):
    """User A cannot change User B's password - each user changes own."""
    email_a = unique_email("usera")
    email_b = unique_email("userb")

    client_a = _login_client(client, email_a, "pass12345")
    client_b = _login_client(TestClient(client.app), email_b, "pass12345")

    # User A changes their own password
    resp_a = client_a.put(
        "/api/auth/password",
        json={"old_password": "pass12345", "new_password": "newpass123"},
    )
    assert resp_a.status_code == 204

    # User B changes their own password
    resp_b = client_b.put(
        "/api/auth/password",
        json={"old_password": "pass12345", "new_password": "newpass456"},
    )
    assert resp_b.status_code == 204

    # Both can login with new passwords
    new_client_a = TestClient(client.app)
    login_a = new_client_a.post("/api/auth/login", data={"username": email_a, "password": "newpass123"})
    assert login_a.status_code == 200

    new_client_b = TestClient(client.app)
    login_b = new_client_b.post("/api/auth/login", data={"username": email_b, "password": "newpass456"})
    assert login_b.status_code == 200
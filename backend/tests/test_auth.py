"""Testes de autenticação: register, login, logout, me.

Estes testes usam TestClient com cookies reais (não override de get_current_user)
para validar o fluxo completo de auth JWT em httpOnly cookie.
"""

import pytest
from fastapi.testclient import TestClient

from tests.conftest import unique_email


def test_register_success(client: TestClient):
    """POST /api/auth/register cria user e devolve 201."""
    email = unique_email("register")
    res = client.post("/api/auth/register", json={"email": email, "password": "segredo123"})
    assert res.status_code == 201
    data = res.json()
    assert data["email"] == email
    assert "id" in data
    assert "created_at" in data
    assert "password" not in data  # nunca expor password
    assert "password_hash" not in data


def test_register_duplicate_email(client: TestClient):
    """Segundo register com o mesmo email devolve 400."""
    email = unique_email("dup")
    client.post("/api/auth/register", json={"email": email, "password": "segredo123"})
    res = client.post("/api/auth/register", json={"email": email, "password": "outra123"})
    assert res.status_code == 400


def test_register_short_password(client: TestClient):
    """Password com menos de 8 chars devolve 400."""
    res = client.post("/api/auth/register", json={"email": unique_email("short"), "password": "123"})
    assert res.status_code == 400


def test_register_invalid_email(client: TestClient):
    """Email malformado devolve 422 (Pydantic EmailStr)."""
    res = client.post("/api/auth/register", json={"email": "nao-e-email", "password": "segredo123"})
    assert res.status_code == 422


def test_login_success(client: TestClient):
    """Login válido devolve 200 + Set-Cookie httpOnly."""
    email = unique_email("login")
    client.post("/api/auth/register", json={"email": email, "password": "segredo123"})
    res = client.post("/api/auth/login", data={"username": email, "password": "segredo123"})
    assert res.status_code == 200
    # TestClient guarda cookies automaticamente
    assert "token" in res.cookies
    data = res.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == email
    assert "access_token" in data


def test_login_wrong_password(client: TestClient):
    """Password errada devolve 401."""
    email = unique_email("wrong")
    client.post("/api/auth/register", json={"email": email, "password": "segredo123"})
    res = client.post("/api/auth/login", data={"username": email, "password": "errada"})
    assert res.status_code == 401


def test_login_unknown_email(client: TestClient):
    """Email não registado devolve 401."""
    res = client.post("/api/auth/login", data={"username": "nao-existe@test.pt", "password": "segredo123"})
    assert res.status_code == 401


def test_me_with_valid_cookie(client: TestClient):
    """GET /api/auth/me com cookie válido devolve o user."""
    email = unique_email("me")
    client.post("/api/auth/register", json={"email": email, "password": "segredo123"})
    client.post("/api/auth/login", data={"username": email, "password": "segredo123"})
    res = client.get("/api/auth/me")
    assert res.status_code == 200
    assert res.json()["email"] == email


def test_me_without_cookie(client: TestClient):
    """GET /api/auth/me sem cookie devolve 401."""
    res = client.get("/api/auth/me")
    assert res.status_code == 401


def test_logout_clears_cookie(client: TestClient):
    """POST /api/auth/logout apaga o cookie e /me passa a devolver 401."""
    email = unique_email("logout")
    client.post("/api/auth/register", json={"email": email, "password": "segredo123"})
    client.post("/api/auth/login", data={"username": email, "password": "segredo123"})
    assert client.get("/api/auth/me").status_code == 200

    res = client.post("/api/auth/logout")
    assert res.status_code == 204

    assert client.get("/api/auth/me").status_code == 401


def test_protected_endpoint_without_cookie(client: TestClient):
    """GET /api/expenses sem cookie devolve 401."""
    res = client.get("/api/expenses")
    assert res.status_code == 401
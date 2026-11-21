"""Testes de extrato por imagem (US-06)."""

import pytest
from fastapi.testclient import TestClient
from tests.conftest import unique_email
from PIL import Image
import io


def _login_client(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    """Regista e faz login, devolve client com cookies."""
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200
    return client


def _create_test_image() -> bytes:
    """Cria uma imagem de teste simples (1x1 pixel PNG)."""
    img = Image.new("RGB", (100, 100), color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_extrato_imagem_returns_preview(client: TestClient):
    """POST com imagem mock -> 200, preview"""
    email = unique_email("extratoimg")
    client = _login_client(client, email)

    img_bytes = _create_test_image()
    files = {"file": ("test.png", img_bytes, "image/png")}

    resp = client.post("/api/expenses/extrato-imagem", files=files)
    assert resp.status_code == 200
    data = resp.json()
    assert "merchant" in data
    assert "amount" in data
    assert "expense_date" in data
    assert "category" in data
    assert "source" in data
    assert data["source"] == "extrato"
    assert "duplicates" in data
    assert "warning" in data


def test_extrato_imagem_invalid_file(client: TestClient):
    """Arquivo não-imagem -> 400"""
    email = unique_email("extratoinvalid")
    client = _login_client(client, email)

    # Enviar um ficheiro de texto como se fosse imagem
    files = {"file": ("test.txt", b"not an image", "text/plain")}

    resp = client.post("/api/expenses/extrato-imagem", files=files)
    assert resp.status_code == 400


def test_extrato_imagem_too_large(client: TestClient):
    """Imagem > 5MB -> 413"""
    email = unique_email("extratolarge")
    client = _login_client(client, email)

    # Criar imagem grande (6MB)
    large_data = b"x" * (6 * 1024 * 1024)
    files = {"file": ("large.png", large_data, "image/png")}

    resp = client.post("/api/expenses/extrato-imagem", files=files)
    assert resp.status_code == 413


def test_extrato_imagem_requires_auth(client: TestClient):
    """Sem cookie -> 401"""
    img_bytes = _create_test_image()
    files = {"file": ("test.png", img_bytes, "image/png")}

    resp = client.post("/api/expenses/extrato-imagem", files=files)
    assert resp.status_code == 401


def test_extrato_imagem_webp_allowed(client: TestClient):
    """WEBP é formato permitido"""
    email = unique_email("extratowebp")
    client = _login_client(client, email)

    # Criar imagem WEBP
    from PIL import Image
    import io
    img = Image.new("RGB", (100, 100), color="white")
    buf = io.BytesIO()
    img.save(buf, format="WEBP")
    img_bytes = buf.getvalue()

    files = {"file": ("test.webp", img_bytes, "image/webp")}
    resp = client.post("/api/expenses/extrato-imagem", files=files)
    assert resp.status_code == 200


def test_extrato_imagem_jpg_allowed(client: TestClient):
    """JPG é formato permitido"""
    email = unique_email("extratojpg")
    client = _login_client(client, email)

    # Criar imagem JPG
    from PIL import Image
    import io
    img = Image.new("RGB", (100, 100), color="white")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    img_bytes = buf.getvalue()

    files = {"file": ("test.jpg", img_bytes, "image/jpeg")}
    resp = client.post("/api/expenses/extrato-imagem", files=files)
    assert resp.status_code == 200
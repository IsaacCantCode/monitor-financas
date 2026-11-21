"""Testes de exportação CSV."""

import pytest
import csv
import io
from fastapi.testclient import TestClient

from tests.conftest import unique_email
from app.auth import hash_password
from sqlalchemy import text


def _login_client(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    """Regista e faz login, devolve client com cookies."""
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200
    return client


def _create_expense(client: TestClient, **kwargs):
    """Helper para criar despesa via preview+confirm."""
    # Usar preview/texto para criar
    text = kwargs.get("text", "Gastei 25€ no supermercado ontem")
    preview = client.post("/api/expenses/preview/texto", json={"texto": text, "account_id": kwargs.get("account_id")})
    if preview.status_code != 200:
        return None
    data = preview.json()
    confirm = client.post("/api/expenses/confirm", json={
        "merchant": data["merchant"],
        "amount": str(data["amount"]),
        "currency": data["currency"],
        "expense_date": str(data["expense_date"]),
        "category": data["category"],
        "account_id": kwargs.get("account_id"),
        "notes": kwargs.get("notes"),
        "source": data["source"],
        "raw_input": data["raw_input"],
    })
    return confirm


def test_export_csv_returns_csv(client: TestClient):
    """GET /api/expenses/export -> 200, Content-Type text/csv"""
    email = unique_email("export")
    client = _login_client(client, email)

    # Create a test expense
    _create_expense(client, text="Café 2€ ontem")

    resp = client.get("/api/expenses/export")
    assert resp.status_code == 200
    assert "text/csv" in resp.headers.get("content-type", "")
    assert "attachment" in resp.headers.get("content-disposition", "")
    assert "despesas.csv" in resp.headers.get("content-disposition", "")


def test_export_csv_contains_headers(client: TestClient):
    """Primeira linha do CSV contém headers esperados"""
    email = unique_email("exportheaders")
    client = _login_client(client, email)

    _create_expense(client, text="Almoço 15€ hoje")

    resp = client.get("/api/expenses/export")
    content = resp.content.decode("utf-8")
    reader = csv.reader(io.StringIO(content))
    headers = next(reader)

    expected = ["id", "data", "merchant", "amount", "currency", "category", "source", "account", "notes", "created_at"]
    assert headers == expected


def test_export_csv_contains_data(client: TestClient):
    """CSV contém os dados da despesa"""
    email = unique_email("exportdata")
    client = _login_client(client, email)

    # Use a clear merchant name that the AI/fallback will extract
    _create_expense(client, text="Gastei 25€ no Continente ontem", notes="Com amigos")

    resp = client.get("/api/expenses/export")
    content = resp.content.decode("utf-8")
    reader = csv.reader(io.StringIO(content))
    rows = list(reader)

    assert len(rows) >= 2  # header + at least 1 data row
    data_row = rows[1]
    assert data_row[3] == "25.00"  # amount
    assert data_row[8] == "Com amigos"  # notes


def test_export_csv_isolated(client: TestClient):
    """User A exporta, só vê as suas despesas"""
    email_a = unique_email("usera")
    email_b = unique_email("userb")

    client_a = _login_client(client, email_a)
    client_b = _login_client(TestClient(client.app), email_b)

    _create_expense(client_a, text="User A despesa 10€")
    _create_expense(client_b, text="User B despesa 20€")

    resp_a = client_a.get("/api/expenses/export")
    content_a = resp_a.content.decode("utf-8")
    assert "User A despesa" in content_a or "10.00" in content_a
    assert "User B despesa" not in content_a
    assert "20.00" not in content_a

    resp_b = client_b.get("/api/expenses/export")
    content_b = resp_b.content.decode("utf-8")
    assert "User B despesa" in content_b or "20.00" in content_b
    assert "User A despesa" not in content_b


def test_export_csv_requires_auth(client: TestClient):
    """Sem cookie -> 401"""
    resp = client.get("/api/expenses/export")
    assert resp.status_code == 401


def test_export_csv_with_filters(client: TestClient):
    """Export com filtros (categoria, periodo)"""
    email = unique_email("exportfilter")
    client = _login_client(client, email)

    _create_expense(client, text="Supermercado 50€ ontem")  # Alimentação
    _create_expense(client, text="Uber 15€ hoje")  # Transporte

    # Filtrar por categoria
    resp = client.get("/api/expenses/export?categoria=Alimentação")
    content = resp.content.decode("utf-8")
    assert "Supermercado" in content or "50.00" in content
    assert "Uber" not in content
    assert "15.00" not in content

    # Filtrar por search
    resp = client.get("/api/expenses/export?search=Uber")
    content = resp.content.decode("utf-8")
    assert "Uber" in content
    assert "Supermercado" not in content
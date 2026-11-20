"""Testes para confirmação de despesas (Fase 4)."""

import pytest
from datetime import date
from decimal import Decimal
from uuid import uuid4
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import unique_email, _register_and_login


def test_confirm_creates_expense():
    """POST /confirm → 201, despesa na BD."""
    client = TestClient(app)
    _register_and_login(client, unique_email("confirm1"))

    payload = {
        "merchant": "Café Central",
        "amount": "5.50",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Alimentação",
        "source": "texto",
        "raw_input": "Café 5.50€",
    }

    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["merchant"] == "Café Central"
    assert data["amount"] == "5.50"
    assert data["category"] == "Alimentação"
    assert data["source"] == "texto"
    assert "id" in data


def test_confirm_with_account_id():
    """Confirmar com account_id válido → cria despesa ligada à conta."""
    client = TestClient(app)
    _register_and_login(client, unique_email("confirm2"))

    # Criar conta
    conta_resp = client.post("/api/accounts", json={
        "name": "Conta Teste Confirm",
        "type": "corrente",
        "balance_inicial": 1000,
        "currency": "EUR",
        "is_asset": True,
    })
    assert conta_resp.status_code == 201
    conta_id = conta_resp.json()["id"]

    payload = {
        "merchant": "Supermercado",
        "amount": "50.00",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Alimentação",
        "account_id": conta_id,
        "source": "foto",
        "raw_input": "Foto talão",
    }

    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["account_id"] == conta_id

    # Verificar que saldo derivado atualizou
    contas_resp = client.get("/api/accounts")
    conta = next(c for c in contas_resp.json() if c["id"] == conta_id)
    assert conta["saldo_atual"] == "950.00"


def test_confirm_with_notes():
    """Confirmar com notes → notes persistidas."""
    client = TestClient(app)
    _register_and_login(client, unique_email("confirm3"))

    payload = {
        "merchant": "Teste Notes",
        "amount": "10.00",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Outros",
        "source": "chat",
        "raw_input": "teste",
        "notes": "Nota importante",
    }

    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code == 201
    assert response.json()["notes"] == "Nota importante"


def test_confirm_invalid_account():
    """account_id de outro user → 400."""
    client_a = TestClient(app)
    client_b = TestClient(app)
    _register_and_login(client_a, unique_email("confirm4a"))
    _register_and_login(client_b, unique_email("confirm4b"))

    # User A cria conta
    conta_resp = client_a.post("/api/accounts", json={
        "name": "Conta A",
        "type": "corrente",
        "balance_inicial": 1000,
        "currency": "EUR",
        "is_asset": True,
    })
    conta_id = conta_resp.json()["id"]

    # User B tenta confirmar com conta de A
    payload = {
        "merchant": "Teste",
        "amount": "10.00",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Outros",
        "account_id": conta_id,
        "source": "texto",
        "raw_input": "teste",
    }

    response = client_b.post("/api/expenses/confirm", json=payload)
    assert response.status_code == 400
    assert "inválida" in response.json()["detail"].lower()


def test_confirm_invalid_amount():
    """amount <= 0 → 400/422."""
    client = TestClient(app)
    _register_and_login(client, unique_email("confirm5"))

    payload = {
        "merchant": "Teste",
        "amount": "-5",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Outros",
        "source": "texto",
        "raw_input": "teste",
    }
    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code in (400, 422)

    payload["amount"] = "0"
    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code in (400, 422)


def test_confirm_invalid_category():
    """Categoria inválida → 422."""
    client = TestClient(app)
    _register_and_login(client, unique_email("confirm6"))

    payload = {
        "merchant": "Teste",
        "amount": "10.00",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Inexistente",
        "source": "texto",
        "raw_input": "teste",
    }
    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code == 422


def test_confirm_with_duplicates_still_creates():
    """Mesmo com duplicados, cria (não bloqueia)."""
    client = TestClient(app)
    _register_and_login(client, unique_email("confirm7"))

    # Criar despesa original
    client.post("/api/expenses/confirm", json={
        "merchant": "Starbucks",
        "amount": "5.50",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Alimentação",
        "source": "texto",
        "raw_input": "original",
    })

    # Confirmar despesa idêntica (duplicado)
    payload = {
        "merchant": "Starbucks",
        "amount": "5.50",
        "currency": "EUR",
        "expense_date": "2026-11-20",
        "category": "Alimentação",
        "source": "texto",
        "raw_input": "duplicado",
    }
    response = client.post("/api/expenses/confirm", json=payload)
    assert response.status_code == 201

    # Verificar que ambas existem
    resp = client.get("/api/expenses")
    assert len(resp.json()) == 2
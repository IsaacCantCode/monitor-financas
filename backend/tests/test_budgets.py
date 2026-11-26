"""Testes para o endpoint /api/budgets (US-19)."""
from decimal import Decimal
from uuid import uuid4
import random

import pytest
from fastapi.testclient import TestClient


def _make_authed_client(base_client: TestClient, email: str, password: str = "test12345") -> TestClient:
    """Cria novo TestClient autenticado como o user especificado."""
    client = TestClient(base_client.app)
    # Registar se não existir
    reg = client.post("/api/auth/register", json={"email": email, "password": password})
    if reg.status_code == 201:
        pass  # criado agora
    elif reg.status_code == 400 and "already" in reg.text.lower():
        pass  # já existe
    else:
        assert reg.status_code in (201, 400), f"Register failed: {reg.text}"

    # Login
    login_resp = client.post(
        "/api/auth/login",
        data={"username": email, "password": password},
    )
    assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
    return client


def _login_demo(base_client: TestClient) -> TestClient:
    """Retorna TestClient autenticado como demo@monitor.pt."""
    return _make_authed_client(base_client, "demo@monitor.pt", "demo12345")


def _criar_user(base_client: TestClient) -> TestClient:
    """Cria novo user e retorna TestClient autenticado."""
    unique_email = f"test_budget_{random.randint(10000, 99999)}@test.pt"
    return _make_authed_client(base_client, unique_email, "test12345")


def _adicionar_despesa(client: TestClient, merchant: str, amount: float, category: str, days_ago: int):
    """Adiciona despesa direta via confirm com data específica."""
    from datetime import date, timedelta
    expense_date = (date.today() - timedelta(days=days_ago)).isoformat()
    confirm = client.post(
        "/api/expenses/confirm",
        json={
            "merchant": merchant,
            "amount": amount,
            "currency": "EUR",
            "expense_date": expense_date,
            "category": category,
            "source": "chat",
            "raw_input": f"Teste: {merchant} {amount}€",
            "account_id": None,
            "notes": None,
        },
    )
    assert confirm.status_code == 201


def test_create_budget(client: TestClient):
    """POST /api/budgets → 201 com budget criado."""
    authed_client = _criar_user(client)
    response = authed_client.post(
        "/api/budgets",
        json={"category": "Alimentação", "amount": 300.0, "period": "mensal"},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["category"] == "Alimentação"
    assert data["amount"] == "300.00"
    assert data["period"] == "mensal"
    assert "id" in data
    assert "created_at" in data


def test_create_budget_duplicate_category_period(client: TestClient):
    """Criar budget duplicado (mesma categoria + período) → 400."""
    authed_client = _criar_user(client)
    # Primeiro cria
    authed_client.post(
        "/api/budgets",
        json={"category": "Transporte", "amount": 150.0, "period": "mensal"},
    )
    # Segundo tenta criar igual
    response = authed_client.post(
        "/api/budgets",
        json={"category": "Transporte", "amount": 200.0, "period": "mensal"},
    )
    assert response.status_code == 400
    assert "Já existe" in response.json()["detail"]


def test_list_budgets(client: TestClient):
    """GET /api/budgets devolve só os do user."""
    client_a = _criar_user(client)
    client_b = _criar_user(client)

    # User A cria 2 budgets
    client_a.post("/api/budgets", json={"category": "Alimentação", "amount": 300.0, "period": "mensal"})
    client_a.post("/api/budgets", json={"category": "Transporte", "amount": 150.0, "period": "mensal"})

    # User B cria 1 budget
    client_b.post("/api/budgets", json={"category": "Saúde", "amount": 100.0, "period": "mensal"})

    # A lista
    response_a = client_a.get("/api/budgets")
    assert response_a.status_code == 200
    data_a = response_a.json()
    assert len(data_a) == 2
    cats_a = {b["category"] for b in data_a}
    assert cats_a == {"Alimentação", "Transporte"}

    # B lista
    response_b = client_b.get("/api/budgets")
    assert response_b.status_code == 200
    data_b = response_b.json()
    assert len(data_b) == 1
    assert data_b[0]["category"] == "Saúde"


def test_update_budget(client: TestClient):
    """PUT /api/budgets/{id} atualiza amount."""
    authed_client = _criar_user(client)
    # Criar
    create_resp = authed_client.post(
        "/api/budgets",
        json={"category": "Lazer", "amount": 100.0, "period": "mensal"},
    )
    budget_id = create_resp.json()["id"]

    # Atualizar
    response = authed_client.put(
        f"/api/budgets/{budget_id}",
        json={"category": "Lazer", "amount": 200.0, "period": "mensal"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["amount"] == "200.00"
    assert data["id"] == budget_id


def test_delete_budget(client: TestClient):
    """DELETE /api/budgets/{id} → 204."""
    authed_client = _criar_user(client)
    create_resp = authed_client.post(
        "/api/budgets",
        json={"category": "Casa", "amount": 500.0, "period": "mensal"},
    )
    budget_id = create_resp.json()["id"]

    response = authed_client.delete(f"/api/budgets/{budget_id}")
    assert response.status_code == 204

    # Verificar que foi apagado
    list_resp = authed_client.get("/api/budgets")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 0


def test_budget_status_ok(client: TestClient):
    """Gasto < 80% → status 'ok'."""
    authed_client = _criar_user(client)

    # Criar budget de 500€
    authed_client.post(
        "/api/budgets",
        json={"category": "Alimentação", "amount": 500.0, "period": "mensal"},
    )

    # Adicionar despesa de 300€ (60% do budget)
    _adicionar_despesa(authed_client, "Supermercado", 300.0, "Alimentação", 5)

    response = authed_client.get("/api/budgets/status?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    assert len(data["budgets"]) == 1
    b = data["budgets"][0]
    assert b["category"] == "Alimentação"
    assert b["limit"] == "500.00"
    assert b["spent"] == "300.00"
    assert b["remaining"] == "200.00"
    assert b["pct_used"] == 60.0
    assert b["status"] == "ok"


def test_budget_status_warning(client: TestClient):
    """Gasto 80-100% → status 'warning'."""
    authed_client = _criar_user(client)

    # Criar budget de 500€
    authed_client.post(
        "/api/budgets",
        json={"category": "Transporte", "amount": 500.0, "period": "mensal"},
    )

    # Adicionar despesa de 450€ (90% do budget)
    _adicionar_despesa(authed_client, "Uber", 450.0, "Transporte", 5)

    response = authed_client.get("/api/budgets/status?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    assert len(data["budgets"]) == 1
    b = data["budgets"][0]
    assert b["pct_used"] == 90.0
    assert b["status"] == "warning"


def test_budget_status_exceeded(client: TestClient):
    """Gasto > 100% → status 'exceeded'."""
    authed_client = _criar_user(client)

    # Criar budget de 200€
    authed_client.post(
        "/api/budgets",
        json={"category": "Compras", "amount": 200.0, "period": "mensal"},
    )

    # Adicionar despesa de 250€ (125% do budget)
    _adicionar_despesa(authed_client, "Amazon", 250.0, "Compras", 5)

    response = authed_client.get("/api/budgets/status?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    assert len(data["budgets"]) == 1
    b = data["budgets"][0]
    assert b["pct_used"] == 125.0
    assert b["status"] == "exceeded"
    assert b["remaining"] == "-50.00"


def test_budget_isolated(client: TestClient):
    """User A não vê budgets de user B."""
    client_a = _criar_user(client)
    client_b = _criar_user(client)

    # User A cria budget
    client_a.post(
        "/api/budgets",
        json={"category": "Alimentação", "amount": 300.0, "period": "mensal"},
    )

    # User A vê
    response_a = client_a.get("/api/budgets")
    assert response_a.status_code == 200
    assert len(response_a.json()) == 1

    # User B não vê
    response_b = client_b.get("/api/budgets")
    assert response_b.status_code == 200
    assert len(response_b.json()) == 0


def test_budget_requires_auth(client: TestClient):
    """Sem cookie → 401."""
    response = client.get("/api/budgets")
    assert response.status_code == 401

    response = client.post("/api/budgets", json={"category": "Alimentação", "amount": 100.0})
    assert response.status_code == 401

    response = client.get("/api/budgets/status")
    assert response.status_code == 401
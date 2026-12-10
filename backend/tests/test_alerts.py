"""Testes para o endpoint /api/alerts (US-18)."""
from decimal import Decimal
import random

import pytest
from fastapi.testclient import TestClient


def _make_authed_client(base_client: TestClient, email: str, password: str = "test12345") -> TestClient:
    """Cria novo TestClient autenticado como o user especificado."""
    client = TestClient(base_client.app)
    reg = client.post("/api/auth/register", json={"email": email, "password": password})
    if reg.status_code == 201:
        pass
    elif reg.status_code == 400 and "already" in reg.text.lower():
        pass
    else:
        assert reg.status_code in (201, 400), f"Register failed: {reg.text}"

    login_resp = client.post(
        "/api/auth/login",
        data={"username": email, "password": password},
    )
    assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
    return client


def _criar_user(base_client: TestClient) -> TestClient:
    """Cria novo user e retorna TestClient autenticado."""
    unique_email = f"test_alert_{random.randint(10000, 99999)}@test.pt"
    return _make_authed_client(base_client, unique_email, "test12345")


def _criar_orcamento(client: TestClient, category: str, amount: float, period: str = "mensal") -> str:
    """Cria um orçamento e retorna o ID."""
    resp = client.post(
        "/api/budgets",
        json={"category": category, "amount": amount, "period": period},
    )
    assert resp.status_code == 201
    return resp.json()["id"]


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


def test_create_alert(client: TestClient):
    """POST /api/alerts → 201 com alerta criado."""
    authed_client = _criar_user(client)
    budget_id = _criar_orcamento(authed_client, "Alimentação", 300.0)

    response = authed_client.post(
        "/api/alerts",
        json={"budget_id": budget_id, "threshold_pct": 80},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["budget_id"] == budget_id
    assert data["threshold_pct"] == 80
    assert data["is_active"] is True
    assert "id" in data


def test_create_alert_requires_budget(client: TestClient):
    """Criar alerta com budget_id inválido → 400."""
    authed_client = _criar_user(client)

    response = authed_client.post(
        "/api/alerts",
        json={"budget_id": "00000000-0000-0000-0000-000000000000", "threshold_pct": 80},
    )
    assert response.status_code == 400
    assert "Orçamento não encontrado" in response.json()["detail"]


def test_create_alert_duplicate_threshold(client: TestClient):
    """Criar alerta duplicado (mesmo budget + threshold) → 400."""
    authed_client = _criar_user(client)
    budget_id = _criar_orcamento(authed_client, "Transporte", 200.0)

    # Primeiro alerta
    authed_client.post("/api/alerts", json={"budget_id": budget_id, "threshold_pct": 80})

    # Segundo alerta mesmo threshold
    response = authed_client.post(
        "/api/alerts",
        json={"budget_id": budget_id, "threshold_pct": 80},
    )
    assert response.status_code == 400
    assert "Já existe" in response.json()["detail"]


def test_alert_active_when_threshold_reached(client: TestClient):
    """Gasto >= 80% → aparece em /active."""
    authed_client = _criar_user(client)
    budget_id = _criar_orcamento(authed_client, "Alimentação", 500.0)

    # Criar alerta 80%
    authed_client.post("/api/alerts", json={"budget_id": budget_id, "threshold_pct": 80})

    # Adicionar despesa de 450€ (90% do budget)
    _adicionar_despesa(authed_client, "Supermercado", 450.0, "Alimentação", 5)

    response = authed_client.get("/api/alerts/active")
    assert response.status_code == 200
    data = response.json()

    assert len(data) == 1
    alert = data[0]
    assert alert["category"] == "Alimentação"
    assert alert["threshold_pct"] == 80
    assert alert["pct_used"] == 90.0
    assert "Gastaste 90%" in alert["message"]


def test_alert_not_active_below_threshold(client: TestClient):
    """Gasto < 80% → não aparece em /active."""
    authed_client = _criar_user(client)
    budget_id = _criar_orcamento(authed_client, "Transporte", 500.0)

    # Criar alerta 80%
    authed_client.post("/api/alerts", json={"budget_id": budget_id, "threshold_pct": 80})

    # Adicionar despesa de 300€ (60% do budget)
    _adicionar_despesa(authed_client, "Uber", 300.0, "Transporte", 5)

    response = authed_client.get("/api/alerts/active")
    assert response.status_code == 200
    data = response.json()

    assert len(data) == 0


def test_alert_100_threshold(client: TestClient):
    """Alerta com threshold 100% só dispara quando excede."""
    authed_client = _criar_user(client)
    budget_id = _criar_orcamento(authed_client, "Compras", 200.0)

    # Criar alerta 100%
    authed_client.post("/api/alerts", json={"budget_id": budget_id, "threshold_pct": 100})

    # Adicionar despesa de 150€ (75% - não deve disparar)
    _adicionar_despesa(authed_client, "Loja", 150.0, "Compras", 5)

    response = authed_client.get("/api/alerts/active")
    assert response.status_code == 200
    assert len(response.json()) == 0

    # Adicionar mais 60€ (total 210€ = 105% - deve disparar)
    _adicionar_despesa(authed_client, "Loja 2", 60.0, "Compras", 3)

    response = authed_client.get("/api/alerts/active")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["pct_used"] >= 100


def test_delete_alert(client: TestClient):
    """DELETE /api/alerts/{id} → 204."""
    authed_client = _criar_user(client)
    budget_id = _criar_orcamento(authed_client, "Casa", 1000.0)

    create_resp = authed_client.post(
        "/api/alerts",
        json={"budget_id": budget_id, "threshold_pct": 80},
    )
    alert_id = create_resp.json()["id"]

    response = authed_client.delete(f"/api/alerts/{alert_id}")
    assert response.status_code == 204

    # Verificar que foi apagado
    list_resp = authed_client.get("/api/alerts")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 0


def test_alert_isolated(client: TestClient):
    """User A não vê alerts de user B."""
    client_a = _criar_user(client)
    client_b = _criar_user(client)

    # User A cria budget e alerta
    budget_id = _criar_orcamento(client_a, "Alimentação", 300.0)
    client_a.post("/api/alerts", json={"budget_id": budget_id, "threshold_pct": 80})

    # User A vê
    response_a = client_a.get("/api/alerts")
    assert response_a.status_code == 200
    assert len(response_a.json()) == 1

    # User B não vê
    response_b = client_b.get("/api/alerts")
    assert response_b.status_code == 200
    assert len(response_b.json()) == 0


def test_alert_requires_auth(client: TestClient):
    """Sem cookie → 401."""
    response = client.get("/api/alerts")
    assert response.status_code == 401

    response = client.post("/api/alerts", json={"budget_id": "xxx", "threshold_pct": 80})
    assert response.status_code == 401

    response = client.get("/api/alerts/active")
    assert response.status_code == 401
"""Testes para o endpoint /api/previsao (US-20)."""
from datetime import date, timedelta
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
    unique_email = f"test_forecast_{random.randint(10000, 99999)}@test.pt"
    return _make_authed_client(base_client, unique_email, "test12345")


def _adicionar_despesa(client: TestClient, merchant: str, amount: float, category: str, days_ago: int):
    """Adiciona despesa direta via confirm com data específica."""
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


def test_previsao_requires_auth(client: TestClient):
    """Sem cookie → 401."""
    response = client.get("/api/previsao")
    assert response.status_code == 401


def test_previsao_returns_empty_for_new_user(client: TestClient):
    """User novo sem despesas → lista vazia."""
    authed_client = _criar_user(client)
    response = authed_client.get("/api/previsao")
    assert response.status_code == 200
    data = response.json()
    assert data == []


def test_previsao_calcula_media_movel_3_meses(client: TestClient):
    """Com 3+ meses de histórico → calcula média móvel."""
    authed_client = _criar_user(client)

    # Hoje é 2026-12-04. Últimos 3 meses completos: Nov, Oct, Sep.
    # Setembro (dias 65-94 atrás): 300 + 150 = 450
    _adicionar_despesa(authed_client, "Supermercado", 300.0, "Alimentação", 80)
    _adicionar_despesa(authed_client, "Restaurante", 150.0, "Alimentação", 75)

    # Outubro (dias 34-64 atrás): 320 + 130 = 450
    _adicionar_despesa(authed_client, "Supermercado", 320.0, "Alimentação", 55)
    _adicionar_despesa(authed_client, "Restaurante", 130.0, "Alimentação", 50)

    # Novembro (dias 4-33 atrás): 310 + 140 = 450
    _adicionar_despesa(authed_client, "Supermercado", 310.0, "Alimentação", 25)
    _adicionar_despesa(authed_client, "Restaurante", 140.0, "Alimentação", 20)

    # Mês atual (Dezembro, dias 0-3) - não deve contar para média móvel de 3 meses
    _adicionar_despesa(authed_client, "Supermercado", 500.0, "Alimentação", 2)

    response = authed_client.get("/api/previsao")
    assert response.status_code == 200
    data = response.json()

    assert len(data) == 1
    previsao = data[0]
    assert previsao["categoria"] == "Alimentação"
    # Média dos últimos 3 meses completos: (450 + 450 + 450) / 3 = 450
    assert previsao["media_movel_3m"] == 450.0
    assert previsao["previsao_proximo_mes"] == 450.0
    assert len(previsao["historico"]) >= 3


def test_previsao_categoria_sem_historico_suficiente(client: TestClient):
    """Categoria com apenas 1-2 meses → usa média simples."""
    authed_client = _criar_user(client)

    # Hoje é 2026-12-04. Apenas 2 meses completos: Nov, Oct.
    # Outubro (dias 34-64 atrás)
    _adicionar_despesa(authed_client, "Uber", 50.0, "Transporte", 50)
    # Novembro (dias 4-33 atrás)
    _adicionar_despesa(authed_client, "Uber", 60.0, "Transporte", 20)

    response = authed_client.get("/api/previsao")
    assert response.status_code == 200
    data = response.json()

    assert len(data) == 1
    previsao = data[0]
    assert previsao["categoria"] == "Transporte"
    # Média simples: (50 + 60) / 2 = 55
    assert previsao["media_movel_3m"] == 55.0
    assert previsao["previsao_proximo_mes"] == 55.0


def test_previsao_multiplas_categorias(client: TestClient):
    """Várias categorias → todas aparecem ordenadas por previsão desc."""
    authed_client = _criar_user(client)

    # Hoje é 2026-12-04. 3 meses completos: Nov, Oct, Sep.
    # Alimentação: 3 meses * 400 = 1200 total (Sep, Oct, Nov)
    for days in [80, 55, 25]:  # Sep, Oct, Nov
        _adicionar_despesa(authed_client, "Mercado", 400.0, "Alimentação", days)

    # Transporte: 3 meses * 200 = 600 total (Sep, Oct, Nov)
    for days in [80, 55, 25]:
        _adicionar_despesa(authed_client, "Comboio", 200.0, "Transporte", days)

    # Lazer: apenas 1 mês (Novembro) * 100
    _adicionar_despesa(authed_client, "Cinema", 100.0, "Lazer", 25)

    response = authed_client.get("/api/previsao")
    assert response.status_code == 200
    data = response.json()

    assert len(data) == 3
    # Deve vir ordenado por previsão desc: Alimentação (400), Transporte (200), Lazer (100)
    assert data[0]["categoria"] == "Alimentação"
    assert data[0]["previsao_proximo_mes"] == 400.0
    assert data[1]["categoria"] == "Transporte"
    assert data[1]["previsao_proximo_mes"] == 200.0
    assert data[2]["categoria"] == "Lazer"
    assert data[2]["previsao_proximo_mes"] == 100.0


def test_previsao_isolada_entre_users(client: TestClient):
    """User A não vê previsão de user B."""
    client_a = _criar_user(client)
    client_b = _criar_user(client)

    # User A tem dados
    for days in [100, 70, 40]:
        _adicionar_despesa(client_a, "Mercado", 300.0, "Alimentação", days)

    # User A vê previsão
    response_a = client_a.get("/api/previsao")
    assert response_a.status_code == 200
    assert len(response_a.json()) == 1

    # User B não vê nada
    response_b = client_b.get("/api/previsao")
    assert response_b.status_code == 200
    assert len(response_b.json()) == 0
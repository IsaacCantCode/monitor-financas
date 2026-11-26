"""Testes para o endpoint /api/comparacao (FASE 11)."""
from datetime import date, timedelta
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
    unique_email = f"test_comp_{random.randint(10000, 99999)}@test.pt"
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


def test_comparacao_returns_structure(client: TestClient):
    """GET /api/comparacao?periodo=mensal → 200 com estrutura completa."""
    authed_client = _login_demo(client)
    response = authed_client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 200
    data = response.json()
    assert "periodo" in data
    assert "periodo_atual" in data
    assert "periodo_anterior" in data
    assert "delta_total" in data
    assert "delta_total_pct" in data
    assert "por_categoria" in data

    # Verificar estrutura aninhada
    assert "inicio" in data["periodo_atual"]
    assert "fim" in data["periodo_atual"]
    assert "total" in data["periodo_atual"]
    assert "inicio" in data["periodo_anterior"]
    assert "fim" in data["periodo_anterior"]
    assert "total" in data["periodo_anterior"]

    # Verificar por_categoria
    for cat, vals in data["por_categoria"].items():
        assert "atual" in vals
        assert "anterior" in vals
        assert "delta_abs" in vals
        assert "delta_pct" in vals


def test_comparacao_delta_negativo(client: TestClient):
    """atual < anterior → delta_total negativo (gastou menos = bom)."""
    authed_client = _criar_user(client)

    # Adicionar despesas APENAS no período anterior (30-60 dias atrás)
    hoje = date.today()
    anterior = hoje - timedelta(days=45)  # no período anterior
    _adicionar_despesa(authed_client, "Supermercado Anterior", 100.0, "Alimentação", 45)

    response = authed_client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    # Período atual deve ser 0, anterior 100
    assert data["periodo_atual"]["total"] == 0
    assert data["periodo_anterior"]["total"] == 100
    # Delta = atual - anterior = -100 (negativo = gastou menos)
    assert data["delta_total"] == -100
    assert data["delta_total_pct"] == -100.0


def test_comparacao_delta_positivo(client: TestClient):
    """atual > anterior → delta_total positivo (gastou mais)."""
    authed_client = _criar_user(client)

    # Adicionar despesas APENAS no período atual (últimos 30 dias)
    _adicionar_despesa(authed_client, "Supermercado Atual", 150.0, "Alimentação", 15)

    response = authed_client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    # Período atual 150, anterior 0
    assert data["periodo_atual"]["total"] == 150
    assert data["periodo_anterior"]["total"] == 0
    # Delta = 150 - 0 = +150
    assert data["delta_total"] == 150
    assert data["delta_total_pct"] == 100.0  # 100% increase from 0


def test_comparacao_por_categoria(client: TestClient):
    """Verifica que categorias têm atual, anterior, delta_abs, delta_pct."""
    authed_client = _criar_user(client)

    # Despesa no período atual
    _adicionar_despesa(authed_client, "Uber Atual", 50.0, "Transporte", 10)
    # Despesa no período anterior
    _adicionar_despesa(authed_client, "Uber Anterior", 30.0, "Transporte", 40)

    response = authed_client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    assert "Transporte" in data["por_categoria"]
    cat = data["por_categoria"]["Transporte"]
    assert cat["atual"] == 50.0
    assert cat["anterior"] == 30.0
    assert cat["delta_abs"] == 20.0
    assert cat["delta_pct"] == pytest.approx(66.7, rel=0.1)  # 20/30 * 100


def test_comparacao_categoria_nova_atual(client: TestClient):
    """Categoria só existe no período atual."""
    authed_client = _criar_user(client)

    _adicionar_despesa(authed_client, "Farmácia Nova", 25.0, "Saúde", 5)

    response = authed_client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    assert "Saúde" in data["por_categoria"]
    cat = data["por_categoria"]["Saúde"]
    assert cat["atual"] == 25.0
    assert cat["anterior"] == 0.0
    assert cat["delta_abs"] == 25.0
    assert cat["delta_pct"] == 100.0


def test_comparacao_categoria_somente_anterior(client: TestClient):
    """Categoria só existe no período anterior."""
    authed_client = _criar_user(client)

    _adicionar_despesa(authed_client, "Cinema Antigo", 40.0, "Lazer", 40)

    response = authed_client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 200
    data = response.json()

    assert "Lazer" in data["por_categoria"]
    cat = data["por_categoria"]["Lazer"]
    assert cat["atual"] == 0.0
    assert cat["anterior"] == 40.0
    assert cat["delta_abs"] == -40.0
    assert cat["delta_pct"] == -100.0


def test_comparacao_isolated(client: TestClient):
    """User A não vê comparação de user B."""
    client_a = _criar_user(client)
    client_b = _criar_user(client)

    # User A gasta 100
    _adicionar_despesa(client_a, "Gasto A", 100.0, "Alimentação", 15)

    response_a = client_a.get("/api/comparacao?periodo=mensal")
    response_b = client_b.get("/api/comparacao?periodo=mensal")

    assert response_a.status_code == 200
    assert response_b.status_code == 200

    data_a = response_a.json()
    data_b = response_b.json()

    # A deve ter 100 no atual, B deve ter 0
    assert data_a["periodo_atual"]["total"] == 100
    assert data_b["periodo_atual"]["total"] == 0


def test_comparacao_requires_auth(client: TestClient):
    """Sem cookie → 401."""
    response = client.get("/api/comparacao?periodo=mensal")
    assert response.status_code == 401


def test_comparacao_all_periodos(client: TestClient):
    """Testa todos os períodos válidos."""
    authed_client = _login_demo(client)

    periodos = ["semanal", "mensal", "bimestral", "trimestral", "semestral", "anual"]

    for periodo in periodos:
        response = authed_client.get(f"/api/comparacao?periodo={periodo}")
        assert response.status_code == 200, f"Falhou para período: {periodo}"
        data = response.json()
        assert data["periodo"] == periodo
        assert "periodo_atual" in data
        assert "periodo_anterior" in data


def test_comparacao_periodo_invalido(client: TestClient):
    """Período inválido → usa padrão ou 422."""
    authed_client = _login_demo(client)
    response = authed_client.get("/api/comparacao?periodo=invalido")
    # Deve aceitar e usar fallback ou devolver 422
    assert response.status_code in (200, 422)


def test_comparacao_todo_periodo(client: TestClient):
    """Período 'todo' → compara com vazio (início dos tempos)."""
    authed_client = _login_demo(client)
    response = authed_client.get("/api/comparacao?periodo=todo")
    assert response.status_code == 200
    data = response.json()
    assert data["periodo"] == "todo"
    # Período anterior deve ser vazio (inicio == fim)
    assert data["periodo_anterior"]["inicio"] == data["periodo_anterior"]["fim"]
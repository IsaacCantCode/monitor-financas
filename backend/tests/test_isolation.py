"""Testes de isolamento multi-user: User A não vê dados de User B.

Cada teste usa 2 TestClients independentes (cookies separados) para simular
dois utilizadores autenticados em sessões distintas.
"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import unique_email


@pytest.fixture
def client_a() -> TestClient:
    """TestClient para User A."""
    return TestClient(app)


@pytest.fixture
def client_b() -> TestClient:
    """TestClient para User B."""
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


def test_expenses_isolated_between_users(client_a: TestClient, client_b: TestClient):
    """User A cria despesa, User B não vê."""
    _register_and_login(client_a, unique_email("alice1"))
    _register_and_login(client_b, unique_email("bob1"))

    # A cria despesa
    res = client_a.post("/api/expenses/texto", json={"texto": "Café 2€ alimentação"})
    assert res.status_code in (200, 201)

    # A vê
    res_a = client_a.get("/api/expenses")
    assert len(res_a.json()) >= 1

    # B NÃO vê
    res_b = client_b.get("/api/expenses")
    assert res_b.json() == []


def test_delete_other_user_expense_forbidden(client_a: TestClient, client_b: TestClient):
    """User B não consegue apagar despesa de User A."""
    _register_and_login(client_a, unique_email("alice2"))
    _register_and_login(client_b, unique_email("bob2"))

    # A cria despesa
    res = client_a.post("/api/expenses/texto", json={"texto": "Almoço 15€ alimentação"})
    expense_id = res.json()["id"]

    # B tenta apagar → deve falhar (404 ou 403)
    res_del = client_b.delete(f"/api/expenses/{expense_id}")
    assert res_del.status_code in (403, 404)

    # Confirma que a despesa de A ainda existe
    res_a = client_a.get("/api/expenses")
    assert any(e["id"] == expense_id for e in res_a.json())


def test_summary_isolated(client_a: TestClient, client_b: TestClient):
    """User B não vê totais de despesas de User A no /resumo."""
    _register_and_login(client_a, unique_email("alice3"))
    _register_and_login(client_b, unique_email("bob3"))

    # A cria 2 despesas
    client_a.post("/api/expenses/texto", json={"texto": "Café 2€ alimentação"})
    client_a.post("/api/expenses/texto", json={"texto": "Metro 3€ transporte"})

    # B consulta resumo → total deve ser 0
    res_b = client_b.get("/api/resumo?periodo=mensal")
    assert res_b.status_code == 200
    data = res_b.json()
    # O resumo devolve um dict com totais_por_categoria
    total = sum(data.get("totais_por_categoria", {}).values())
    assert total == 0 or total == 0.0


def test_income_isolated(client_a: TestClient, client_b: TestClient):
    """User A cria rendimento, User B não vê."""
    _register_and_login(client_a, unique_email("alice4"))
    _register_and_login(client_b, unique_email("bob4"))

    # Use today's date to ensure it falls within default "mensal" period
    from datetime import date
    today = date.today().isoformat()

    client_a.post("/api/incomes", json={
        "source": "Salário",
        "amount": 2000,
        "frequency": "mensal",
        "income_date": today,
        "category": "Salário"
    })

    res_a = client_a.get("/api/incomes")
    assert len(res_a.json()) >= 1

    res_b = client_b.get("/api/incomes")
    assert res_b.json() == []
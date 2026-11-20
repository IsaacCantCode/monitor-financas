"""Testes CRUD de despesas: PUT, GET com filtros, paginação, isolamento."""

import pytest
from decimal import Decimal
from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import unique_email


def _register_and_login(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, f"Login falhou para {email}: {res.text}"
    return client


def test_put_expense_updates_fields():
    """PUT atualiza merchant e amount → 200 + valores novos."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put1"))

    # Criar despesa
    res = client.post("/api/expenses/texto", json={"texto": "Café 2.50€ alimentação"})
    assert res.status_code in (200, 201)
    expense_id = res.json()["id"]

    # Atualizar
    res = client.put(f"/api/expenses/{expense_id}", json={
        "merchant": "Café Central",
        "amount": "5.00"
    })
    assert res.status_code == 200
    data = res.json()
    assert data["merchant"] == "Café Central"
    assert data["amount"] == "5.00"


def test_put_expense_partial_update():
    """PUT só com amount não altera merchant."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put2"))

    res = client.post("/api/expenses/texto", json={"texto": "Almoço 15€ alimentação"})
    expense_id = res.json()["id"]
    original_merchant = res.json()["merchant"]

    res = client.put(f"/api/expenses/{expense_id}", json={"amount": "20.00"})
    assert res.status_code == 200
    data = res.json()
    assert data["merchant"] == original_merchant
    assert data["amount"] == "20.00"


def test_put_expense_not_found():
    """PUT id inexistente → 404."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put3"))

    fake_id = str(uuid4())
    res = client.put(f"/api/expenses/{fake_id}", json={"amount": "10.00"})
    assert res.status_code == 404


def test_put_expense_other_user_forbidden():
    """User B tenta editar despesa de User A → 404."""
    client_a = TestClient(app)
    client_b = TestClient(app)
    _register_and_login(client_a, unique_email("put4a"))
    _register_and_login(client_b, unique_email("put4b"))

    # A cria despesa
    res = client_a.post("/api/expenses/texto", json={"texto": "Lanche 3€ alimentação"})
    expense_id = res.json()["id"]

    # B tenta editar
    res = client_b.put(f"/api/expenses/{expense_id}", json={"amount": "100.00"})
    assert res.status_code == 404


def test_get_expenses_filter_by_category():
    """GET com categoria filtra corretamente."""
    client = TestClient(app)
    _register_and_login(client, unique_email("filter1"))

    client.post("/api/expenses/texto", json={"texto": "Café 2€ alimentação"})
    client.post("/api/expenses/texto", json={"texto": "Metro 3€ transporte"})

    res = client.get("/api/expenses?categoria=Alimentação")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert data[0]["category"] == "Alimentação"


def test_get_expenses_filter_by_search():
    """GET com search filtra por merchant (case-insensitive)."""
    client = TestClient(app)
    _register_and_login(client, unique_email("filter2"))

    # Criar despesas com merchant conhecido
    client.post("/api/expenses/texto", json={"texto": "Starbucks cafe 5€ alimentação"})
    client.post("/api/expenses/texto", json={"texto": "McDonalds almoco 15€ alimentação"})

    # Busca parcial
    res = client.get("/api/expenses?search=starbucks")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert "starbucks" in data[0]["merchant"].lower()

    # Case-insensitive
    res = client.get("/api/expenses?search=STARBUCKS")
    assert res.status_code == 200
    assert len(res.json()) == 1

    # Busca que não encontra nada
    res = client.get("/api/expenses?search=inexistente")
    assert res.status_code == 200
    assert len(res.json()) == 0


def test_get_expenses_filter_by_periodo():
    """GET com periodo=mensal filtra por data."""
    client = TestClient(app)
    _register_and_login(client, unique_email("filter3"))

    # Despesa antiga (fora do período mensal)
    old_date = (date.today() - timedelta(days=60)).isoformat()
    client.post("/api/expenses", json={
        "merchant": "Antiga",
        "amount": "10",
        "expense_date": old_date,
        "category": "Alimentação"
    })

    # Despesa recente (dentro do período)
    client.post("/api/expenses/texto", json={"texto": "Recente 5€ alimentação"})

    res = client.get("/api/expenses?periodo=mensal")
    assert res.status_code == 200
    data = res.json()
    # Deve vir apenas a despesa recente
    assert len(data) >= 1
    for d in data:
        assert d["merchant"] != "Antiga"


def test_get_expenses_pagination():
    """GET limite=1&offset=0 e offset=1 devolvem páginas diferentes."""
    client = TestClient(app)
    _register_and_login(client, unique_email("page"))

    # Criar 3 despesas
    for i in range(3):
        client.post("/api/expenses/texto", json={"texto": f"Item {i} {i}€ alimentação"})

    res1 = client.get("/api/expenses?limite=1&offset=0")
    res2 = client.get("/api/expenses?limite=1&offset=1")
    res3 = client.get("/api/expenses?limite=1&offset=2")

    assert res1.status_code == 200
    assert res2.status_code == 200
    assert res3.status_code == 200

    # IDs devem ser diferentes
    id1 = res1.json()[0]["id"]
    id2 = res2.json()[0]["id"]
    id3 = res3.json()[0]["id"]
    assert len({id1, id2, id3}) == 3


def test_put_expense_invalid_amount():
    """PUT com amount <= 0 → 400/422."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put5"))

    res = client.post("/api/expenses/texto", json={"texto": "Teste 10€ alimentação"})
    expense_id = res.json()["id"]

    res = client.put(f"/api/expenses/{expense_id}", json={"amount": "-5"})
    assert res.status_code in (400, 422)

    res = client.put(f"/api/expenses/{expense_id}", json={"amount": "0"})
    assert res.status_code in (400, 422)


def test_put_expense_invalid_category():
    """PUT com categoria inválida → 422 (Pydantic validation)."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put6"))

    res = client.post("/api/expenses/texto", json={"texto": "Teste 10€ alimentação"})
    expense_id = res.json()["id"]

    res = client.put(f"/api/expenses/{expense_id}", json={"category": "Inexistente"})
    assert res.status_code == 422


def test_put_expense_with_account_id():
    """PUT com account_id válido → atualiza account_id."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put7"))

    # Criar conta
    conta_resp = client.post("/api/accounts", json={
        "name": "Conta PUT",
        "type": "corrente",
        "balance_inicial": 500,
        "currency": "EUR",
        "is_asset": True,
    })
    assert conta_resp.status_code == 201
    conta_id = conta_resp.json()["id"]

    # Criar despesa sem conta
    res = client.post("/api/expenses/texto", json={"texto": "Teste 10€ alimentação"})
    expense_id = res.json()["id"]

    # Atualizar com account_id
    res = client.put(f"/api/expenses/{expense_id}", json={"account_id": conta_id})
    assert res.status_code == 200
    assert res.json()["account_id"] == conta_id


def test_put_expense_with_notes():
    """PUT com notes → atualiza notes."""
    client = TestClient(app)
    _register_and_login(client, unique_email("put8"))

    res = client.post("/api/expenses/texto", json={"texto": "Teste 10€ alimentação"})
    expense_id = res.json()["id"]

    res = client.put(f"/api/expenses/{expense_id}", json={"notes": "Nota de teste"})
    assert res.status_code == 200
    assert res.json()["notes"] == "Nota de teste"


def test_get_expenses_filter_by_account_id():
    """GET com account_id filtra corretamente."""
    client = TestClient(app)
    _register_and_login(client, unique_email("filter4"))

    # Criar 2 contas
    conta1_resp = client.post("/api/accounts", json={
        "name": "Conta 1",
        "type": "corrente",
        "balance_inicial": 1000,
        "currency": "EUR",
        "is_asset": True,
    })
    conta1_id = conta1_resp.json()["id"]

    conta2_resp = client.post("/api/accounts", json={
        "name": "Conta 2",
        "type": "poupanca",
        "balance_inicial": 2000,
        "currency": "EUR",
        "is_asset": True,
    })
    conta2_id = conta2_resp.json()["id"]

    # Criar despesas em contas diferentes
    client.post("/api/expenses/texto", json={"texto": "Despesa conta 1 10€ alimentação", "account_id": conta1_id})
    client.post("/api/expenses/texto", json={"texto": "Despesa conta 2 20€ transporte", "account_id": conta2_id})
    client.post("/api/expenses/texto", json={"texto": "Despesa dinheiro 5€ lazer"})  # sem conta

    # Filtrar por conta 1
    res = client.get(f"/api/expenses?account_id={conta1_id}")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert data[0]["account_id"] == conta1_id

    # Filtrar por conta 2
    res = client.get(f"/api/expenses?account_id={conta2_id}")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert data[0]["account_id"] == conta2_id

    # Filtrar sem conta (dinheiro) - account_id não é um filtro para null, apenas para UUID
    # Verificar que total é 3
    res = client.get("/api/expenses")
    assert res.status_code == 200
    assert len(res.json()) == 3
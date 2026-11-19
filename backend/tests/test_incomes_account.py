"""Testes para account_id em rendimentos."""

import pytest
from fastapi.testclient import TestClient
import time

from app.main import app


def _register_and_login(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, f"Login falhou para {email}: {res.text}"
    return client


def unique_email(base: str) -> str:
    """Gera email único com timestamp para evitar conflitos entre runs."""
    return f"{base}_{int(time.time() * 1000)}@test.pt"


class TestIncomesAccount:
    """Testes para account_id em rendimentos."""

    def test_create_income_with_account_id(self, monkeypatch):
        """Criar rendimento com account_id válido → 201."""
        client = TestClient(app)
        email = unique_email("income_acct1")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Rendimento",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # Criar rendimento com account_id
        resp = client.post("/api/incomes", json={
            "source": "Salário",
            "amount": 1500,
            "currency": "EUR",
            "frequency": "mensal",
            "income_date": "2024-01-15",
            "category": "Salário",
            "account_id": conta_id,
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["account_id"] == conta_id

    def test_create_income_without_account_id(self, monkeypatch):
        """Criar rendimento sem account_id → 201, account_id=null."""
        client = TestClient(app)
        email = unique_email("income_acct2")
        _register_and_login(client, email)

        resp = client.post("/api/incomes", json={
            "source": "Freelance",
            "amount": 500,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-20",
            "category": "Freelance",
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["account_id"] is None

    def test_create_income_with_invalid_account_id_rejected(self, monkeypatch):
        """Criar rendimento com account_id de outro user → 400."""
        client_a = TestClient(app)
        client_b = TestClient(app)
        email_a = unique_email("income_acct3a")
        email_b = unique_email("income_acct3b")
        _register_and_login(client_a, email_a)
        _register_and_login(client_b, email_b)

        # User A cria conta
        conta_resp = client_a.post("/api/accounts", json={
            "name": "Conta A",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # User B tenta criar rendimento com conta de A
        resp = client_b.post("/api/incomes", json={
            "source": "Teste",
            "amount": 100,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-01",
            "category": "Outros",
            "account_id": conta_id,
        })
        assert resp.status_code == 400
        assert "inválida" in resp.json()["detail"].lower()

    def test_update_income_account_id(self, monkeypatch):
        """PUT em rendimento para mudar account_id."""
        client = TestClient(app)
        email = unique_email("income_acct4")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Original",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # Criar rendimento sem conta
        create_resp = client.post("/api/incomes", json={
            "source": "Teste",
            "amount": 100,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-01",
            "category": "Outros",
        })
        assert create_resp.status_code == 201
        income_id = create_resp.json()["id"]
        assert create_resp.json()["account_id"] is None

        # Criar segunda conta
        conta2_resp = client.post("/api/accounts", json={
            "name": "Conta Nova",
            "type": "poupanca",
            "balance_inicial": 500,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta2_resp.status_code == 201
        conta2_id = conta2_resp.json()["id"]

        # Atualizar rendimento para usar conta 2
        put_resp = client.put(f"/api/incomes/{income_id}", json={
            "source": "Teste",
            "amount": 100,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-01",
            "category": "Outros",
            "account_id": conta2_id,
        })
        assert put_resp.status_code == 200
        assert put_resp.json()["account_id"] == conta2_id

    def test_update_income_remove_account_id(self, monkeypatch):
        """PUT em rendimento para remover account_id (set null)."""
        client = TestClient(app)
        email = unique_email("income_acct5")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Teste",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # Criar rendimento COM conta
        create_resp = client.post("/api/incomes", json={
            "source": "Teste",
            "amount": 100,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-01",
            "category": "Outros",
            "account_id": conta_id,
        })
        assert create_resp.status_code == 201
        income_id = create_resp.json()["id"]
        assert create_resp.json()["account_id"] == conta_id

        # Atualizar para remover conta (null)
        put_resp = client.put(f"/api/incomes/{income_id}", json={
            "source": "Teste",
            "amount": 100,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-01",
            "category": "Outros",
            "account_id": None,
        })
        assert put_resp.status_code == 200
        assert put_resp.json()["account_id"] is None

    def test_list_incomes_includes_account_id(self, monkeypatch):
        """GET /incomes devolve account_id."""
        client = TestClient(app)
        email = unique_email("income_acct6")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta List",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # Criar rendimento com conta (usar data recente para passar no filtro mensal)
        from datetime import date, timedelta
        recent_date = (date.today() - timedelta(days=5)).isoformat()
        client.post("/api/incomes", json={
            "source": "List Test",
            "amount": 200,
            "currency": "EUR",
            "frequency": "mensal",
            "income_date": recent_date,
            "category": "Salário",
            "account_id": conta_id,
        })

        # Listar
        resp = client.get("/api/incomes")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 1
        assert data[0]["account_id"] == conta_id
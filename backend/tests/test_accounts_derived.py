"""Testes para saldo derivado por conta + account_id em transações + notes."""

import pytest
from decimal import Decimal
from uuid import UUID
from fastapi.testclient import TestClient
import time

from app.main import app


def _register_and_login(client: TestClient, email: str, password: str = "segredo123") -> TestClient:
    # Try to register, ignore if already exists
    client.post("/api/auth/register", json={"email": email, "password": password})
    res = client.post("/api/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, f"Login falhou para {email}: {res.text}"
    return client


def unique_email(base: str) -> str:
    """Gera email único com timestamp para evitar conflitos entre runs."""
    return f"{base}_{int(time.time() * 1000)}@test.pt"


class TestAccountsDerivedBalance:
    """Testes para cálculo de saldo derivado."""

    def test_expense_with_account_debits_balance(self):
        """Cria conta (bal=1000), cria despesa 100 ligada → saldo_atual=900."""
        client = TestClient(app)
        email = unique_email("derived1")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Teste Derived1",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar despesa ligada à conta
        despesa_resp = client.post("/api/expenses/texto", json={
            "texto": "Almoço 100€",
            "account_id": conta_id,
        })
        assert despesa_resp.status_code == 201

        # Verificar saldo atual via /accounts
        contas_resp = client.get("/api/accounts")
        assert contas_resp.status_code == 200
        contas = contas_resp.json()
        conta_atual = next(c for c in contas if c["id"] == conta_id)
        assert conta_atual["saldo_atual"] == "900.00"
        assert conta_atual["balance_inicial"] == "1000.00"
        # total_despesas e total_rendimentos só estão no /summary
        # Verificar via summary
        summary_resp = client.get("/api/accounts/summary")
        assert summary_resp.status_code == 200
        summary = summary_resp.json()
        conta_summary = next(c for c in summary["contas"] if c["id"] == conta_id)
        assert conta_summary["total_despesas"] == "100.00"
        assert conta_summary["total_rendimentos"] in ("0", "0.00")

    def test_expense_without_account_does_not_affect_balance(self):
        """Cria despesa sem account_id → saldo_atual da conta fica igual."""
        client = TestClient(app)
        email = unique_email("derived2")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Teste Derived2",
            "type": "corrente",
            "balance_inicial": 500,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar despesa SEM account_id (dinheiro)
        despesa_resp = client.post("/api/expenses/texto", json={
            "texto": "Café 5€",
        })
        assert despesa_resp.status_code == 201

        # Verificar que saldo não mudou
        contas_resp = client.get("/api/accounts")
        assert contas_resp.status_code == 200
        contas = contas_resp.json()
        conta_atual = next(c for c in contas if c["id"] == conta_id)
        assert conta_atual["saldo_atual"] == "500.00"
        # Verificar via summary que não houve despesas na conta
        summary_resp = client.get("/api/accounts/summary")
        summary = summary_resp.json()
        conta_summary = next(c for c in summary["contas"] if c["id"] == conta_id)
        assert conta_summary["total_despesas"] in ("0", "0.00")

    def test_income_credits_account_balance(self):
        """Cria conta (bal=1000), cria rendimento 500 ligado → saldo_atual=1500."""
        client = TestClient(app)
        email = unique_email("derived3")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Salario Derived3",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar rendimento ligado à conta
        rendimento_resp = client.post("/api/incomes", json={
            "source": "Empresa ABC",
            "amount": 500,
            "currency": "EUR",
            "frequency": "mensal",
            "income_date": "2024-01-15",
            "category": "Salário",
            "account_id": conta_id,
        })
        assert rendimento_resp.status_code == 201

        # Verificar saldo atual
        contas_resp = client.get("/api/accounts")
        assert contas_resp.status_code == 200
        contas = contas_resp.json()
        conta_atual = next(c for c in contas if c["id"] == conta_id)
        assert conta_atual["saldo_atual"] == "1500.00"
        # Verificar via summary
        summary_resp = client.get("/api/accounts/summary")
        summary = summary_resp.json()
        conta_summary = next(c for c in summary["contas"] if c["id"] == conta_id)
        assert conta_summary["total_rendimentos"] == "500.00"
        assert conta_summary["total_despesas"] in ("0", "0.00")

    def test_income_without_account_does_not_affect_balance(self):
        """Rendimento sem account_id → saldo inalterado."""
        client = TestClient(app)
        email = unique_email("derived4")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Teste Derived4",
            "type": "poupanca",
            "balance_inicial": 2000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar rendimento SEM account_id
        rendimento_resp = client.post("/api/incomes", json={
            "source": "Freelance",
            "amount": 300,
            "currency": "EUR",
            "frequency": "pontual",
            "income_date": "2024-01-20",
            "category": "Freelance",
        })
        assert rendimento_resp.status_code == 201

        # Verificar que saldo não mudou
        contas_resp = client.get("/api/accounts")
        assert contas_resp.status_code == 200
        contas = contas_resp.json()
        conta_atual = next(c for c in contas if c["id"] == conta_id)
        assert conta_atual["saldo_atual"] == "2000.00"
        # Verificar via summary que não houve rendimentos na conta
        summary_resp = client.get("/api/accounts/summary")
        summary = summary_resp.json()
        conta_summary = next(c for c in summary["contas"] if c["id"] == conta_id)
        assert conta_summary["total_rendimentos"] in ("0", "0.00")

    def test_account_summary_calculates_correctly(self):
        """Conta + 2 despesas + 1 rendimento → verificar totais."""
        client = TestClient(app)
        email = unique_email("derived5")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Completa Summary Test",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar 2 despesas
        client.post("/api/expenses/texto", json={"texto": "Despesa 1 100€", "account_id": conta_id})
        client.post("/api/expenses/texto", json={"texto": "Despesa 2 50€", "account_id": conta_id})

        # Criar 1 rendimento
        client.post("/api/incomes", json={
            "source": "Salário",
            "amount": 2000,
            "currency": "EUR",
            "frequency": "mensal",
            "income_date": "2024-01-01",
            "category": "Salário",
            "account_id": conta_id,
        })

        # Verificar summary
        summary_resp = client.get("/api/accounts/summary")
        assert summary_resp.status_code == 200
        summary = summary_resp.json()

        conta_summary = next(c for c in summary["contas"] if c["id"] == conta_id)
        assert conta_summary["balance_inicial"] == "1000.00"
        assert conta_summary["total_despesas"] == "150.00"
        assert conta_summary["total_rendimentos"] == "2000.00"
        assert conta_summary["saldo_atual"] == "2850.00"  # 1000 + 2000 - 150

        # Verificar totais globais (apenas a conta criada neste teste)
        assert summary["total_ativos"] == "2850.00"
        assert summary["total_passivos"] in ("0", "0.00")
        assert summary["patrimonio_liquido"] == "2850.00"

    def test_put_account_updates_balance_inicial(self):
        """Mudar balance_inicial → saldo_atual recalcula."""
        client = TestClient(app)
        email = unique_email("derived6")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Editar Derived6",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar despesa
        client.post("/api/expenses/texto", json={"texto": "Despesa 100€", "account_id": conta_id})

        # Verificar saldo inicial
        contas_resp = client.get("/api/accounts")
        contas = contas_resp.json()
        conta_atual = next(c for c in contas if c["id"] == conta_id)
        assert conta_atual["saldo_atual"] == "900.00"

        # Editar balance_inicial
        put_resp = client.put(f"/api/accounts/{conta_id}", json={
            "name": "Conta Editar",
            "type": "corrente",
            "balance_inicial": 2000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert put_resp.status_code == 200

        # Verificar que saldo_atual recalculou
        contas_resp = client.get("/api/accounts")
        contas = contas_resp.json()
        conta_atual = next(c for c in contas if c["id"] == conta_id)
        assert conta_atual["balance_inicial"] == "2000.00"
        assert conta_atual["saldo_atual"] == "1900.00"  # 2000 - 100

    def test_delete_account_sets_null_on_transactions(self):
        """Apagar conta → despesas associadas ficam com account_id=null, não são apagadas."""
        client = TestClient(app)
        email = unique_email("derived7")
        _register_and_login(client, email)

        # Criar conta
        conta_resp = client.post("/api/accounts", json={
            "name": "Conta Apagar Derived7",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta = conta_resp.json()
        conta_id = conta["id"]

        # Criar despesa ligada
        despesa_resp = client.post("/api/expenses/texto", json={"texto": "Despesa 100€", "account_id": conta_id})
        assert despesa_resp.status_code == 201
        despesa_id = despesa_resp.json()["id"]

        # Apagar conta
        del_resp = client.delete(f"/api/accounts/{conta_id}")
        assert del_resp.status_code == 204

        # Verificar que despesa ainda existe mas account_id é null
        despesas_resp = client.get("/api/expenses")
        despesas = despesas_resp.json()
        despesa = next(d for d in despesas if d["id"] == despesa_id)
        assert despesa["account_id"] is None

    def test_expense_with_invalid_account_rejected(self):
        """User A tenta criar despesa com account_id de User B → 400."""
        client_a = TestClient(app)
        client_b = TestClient(app)
        email_a = unique_email("derived8a")
        email_b = unique_email("derived8b")
        _register_and_login(client_a, email_a)
        _register_and_login(client_b, email_b)

        # User A cria conta
        conta_resp = client_a.post("/api/accounts", json={
            "name": "Conta User A Derived8",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # User B tenta criar despesa com conta de User A
        despesa_resp = client_b.post("/api/expenses/texto", json={
            "texto": "Despesa 100€",
            "account_id": conta_id,
        })
        assert despesa_resp.status_code == 400
        assert "inválida" in despesa_resp.json()["detail"].lower()


class TestExpenseNotes:
    """Testes para notas em despesas."""

    def test_expense_with_notes_persisted(self):
        """Criar despesa com notes → GET devolve notes."""
        client = TestClient(app)
        email = unique_email("notes1")
        _register_and_login(client, email)

        resp = client.post("/api/expenses/texto", json={
            "texto": "Almoço 20€",
            "notes": "Reunião com cliente",
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["notes"] == "Reunião com cliente"

        # Verificar via list
        list_resp = client.get("/api/expenses")
        assert list_resp.status_code == 200
        despesas = list_resp.json()
        despesa = despesas[0]
        assert despesa["notes"] == "Reunião com cliente"

    def test_update_notes(self):
        """PUT com notes → notes atualizado."""
        client = TestClient(app)
        email = unique_email("notes2")
        _register_and_login(client, email)

        # Criar despesa
        create_resp = client.post("/api/expenses/texto", json={"texto": "Teste 10€"})
        assert create_resp.status_code == 201
        despesa_id = create_resp.json()["id"]

        # Atualizar notes
        put_resp = client.put(f"/api/expenses/{despesa_id}", json={
            "notes": "Nova nota atualizada",
        })
        assert put_resp.status_code == 200
        assert put_resp.json()["notes"] == "Nova nota atualizada"

    def test_notes_nullable(self):
        """Criar despesa sem notes → notes=null."""
        client = TestClient(app)
        email = unique_email("notes3")
        _register_and_login(client, email)

        resp = client.post("/api/expenses/texto", json={"texto": "Sem notas 5€"})
        assert resp.status_code == 201
        assert resp.json()["notes"] is None


class TestIsolationAccounts:
    """Testes de isolamento multi-user para contas."""

    def test_user_cannot_use_other_user_account(self):
        """User A cria conta, User B tenta criar despesa com account_id de A → 400."""
        client_a = TestClient(app)
        client_b = TestClient(app)
        email_a = unique_email("iso1a")
        email_b = unique_email("iso1b")
        _register_and_login(client_a, email_a)
        _register_and_login(client_b, email_b)

        # User A cria conta
        conta_resp = client_a.post("/api/accounts", json={
            "name": "Conta Privada A Iso1",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })
        assert conta_resp.status_code == 201
        conta_id = conta_resp.json()["id"]

        # User B tenta usar conta de A
        despesa_resp = client_b.post("/api/expenses/texto", json={
            "texto": "Gasto 50€",
            "account_id": conta_id,
        })
        assert despesa_resp.status_code == 400

    def test_account_summary_isolated(self):
        """User A e B com contas → /summary de cada devolve só as suas."""
        client_a = TestClient(app)
        client_b = TestClient(app)
        email_a = unique_email("iso2a")
        email_b = unique_email("iso2b")
        _register_and_login(client_a, email_a)
        _register_and_login(client_b, email_b)

        # User A cria conta
        client_a.post("/api/accounts", json={
            "name": "Conta A Isolada",
            "type": "corrente",
            "balance_inicial": 1000,
            "currency": "EUR",
            "is_asset": True,
        })

        # User B cria conta
        client_b.post("/api/accounts", json={
            "name": "Conta B Isolada",
            "type": "poupanca",
            "balance_inicial": 5000,
            "currency": "EUR",
            "is_asset": True,
        })

        # User A vê só sua conta
        summary_a = client_a.get("/api/accounts/summary").json()
        assert len(summary_a["contas"]) == 1
        assert summary_a["contas"][0]["name"] == "Conta A Isolada"
        assert summary_a["total_ativos"] == "1000.00"

        # User B vê só sua conta
        summary_b = client_b.get("/api/accounts/summary").json()
        assert len(summary_b["contas"]) == 1
        assert summary_b["contas"][0]["name"] == "Conta B Isolada"
        assert summary_b["total_ativos"] == "5000.00"
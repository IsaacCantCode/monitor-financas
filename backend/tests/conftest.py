import pytest
import time
from uuid import uuid4
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import app
from app.db import engine


@pytest.fixture(autouse=True)
def clean_db():
    """
    Limpa dados de teste da base de dados antes e depois de cada teste.
    Remove usuários com emails de teste para evitar conflitos entre runs.
    """
    # Cleanup ANTES do teste
    with engine.begin() as conn:
        conn.execute(text("""
            DELETE FROM budgets
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM expenses
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM incomes
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM accounts
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM recurring_expenses
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM users
            WHERE email LIKE '%@test.pt'
        """))

    yield

    # Cleanup após o teste - ordem correta devido a FKs
    with engine.begin() as conn:
        conn.execute(text("""
            DELETE FROM budgets
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM expenses
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM incomes
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM accounts
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM recurring_expenses
            WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.pt')
        """))
        conn.execute(text("""
            DELETE FROM users
            WHERE email LIKE '%@test.pt'
        """))


def unique_email(base: str) -> str:
    """Gera email único com timestamp para evitar conflitos entre runs."""
    return f"{base}_{int(time.time() * 1000)}_{uuid4().hex[:8]}@test.pt"


@pytest.fixture
def client() -> TestClient:
    """TestClient para testes não-autenticados."""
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
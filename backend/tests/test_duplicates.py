"""Testes para deteção de duplicados (Fase 4)."""

import pytest
from datetime import date, timedelta
from decimal import Decimal
from uuid import uuid4
from fastapi.testclient import TestClient

from app.main import app
from app.routers import expenses as expenses_router
from app.schemas import ExpenseExtract
from tests.conftest import unique_email, _register_and_login


def _create_expense(client, merchant, amount, expense_date, category="Alimentação", source="texto"):
    """Helper para criar despesa via confirm."""
    payload = {
        "merchant": merchant,
        "amount": str(amount),
        "currency": "EUR",
        "expense_date": expense_date.isoformat() if isinstance(expense_date, date) else expense_date,
        "category": category,
        "source": source,
        "raw_input": "teste",
    }
    return client.post("/api/expenses/confirm", json=payload)


def test_find_duplicates_same_merchant_amount():
    """2 despesas semelhantes (mesmo merchant, amount próximo, data próxima) → deteta."""
    client = TestClient(app)
    _register_and_login(client, unique_email("dup1"))

    base_date = date(2026, 11, 15)
    _create_expense(client, "Starbucks", "5.50", base_date)

    # Verificar duplicados via preview
    from app.routers.expenses import _find_duplicates
    from app.db import engine
    from sqlalchemy.orm import Session

    with Session(engine) as db:
        from app.deps import get_current_user
        # Precisamos do user_id - vamos usar o endpoint check-duplicate
        pass

    # Usar endpoint check-duplicate
    resp = client.get("/api/expenses/check-duplicate", params={
        "merchant": "Starbucks",
        "amount": "5.50",
        "expense_date": base_date.isoformat(),
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["count"] == 1
    assert len(data["duplicates"]) == 1
    assert data["duplicates"][0]["merchant"] == "Starbucks"


def test_find_duplicates_amount_tolerance():
    """±5% apanha, ±10% não."""
    client = TestClient(app)
    _register_and_login(client, unique_email("dup2"))

    base_date = date(2026, 11, 15)
    _create_expense(client, "Café", "10.00", base_date)

    # Dentro de ±5% (10.00 * 0.95 = 9.50, * 1.05 = 10.50)
    resp = client.get("/api/expenses/check-duplicate", params={
        "merchant": "Café",
        "amount": "10.25",  # dentro de ±5%
        "expense_date": base_date.isoformat(),
    })
    assert resp.status_code == 200
    assert resp.json()["count"] == 1

    # Fora de ±5% mas dentro de ±10%
    resp = client.get("/api/expenses/check-duplicate", params={
        "merchant": "Café",
        "amount": "10.80",  # fora de ±5% (10.80 > 10.50)
        "expense_date": base_date.isoformat(),
    })
    assert resp.status_code == 200
    assert resp.json()["count"] == 0


def test_find_duplicates_date_tolerance():
    """±3 dias apanha, ±7 não."""
    client = TestClient(app)
    _register_and_login(client, unique_email("dup3"))

    base_date = date(2026, 11, 15)
    _create_expense(client, "Restaurante", "25.00", base_date)

    # Dentro de ±3 dias
    resp = client.get("/api/expenses/check-duplicate", params={
        "merchant": "Restaurante",
        "amount": "25.00",
        "expense_date": (base_date + timedelta(days=2)).isoformat(),
    })
    assert resp.status_code == 200
    assert resp.json()["count"] == 1

    # Fora de ±3 dias (mas dentro de ±7)
    resp = client.get("/api/expenses/check-duplicate", params={
        "merchant": "Restaurante",
        "amount": "25.00",
        "expense_date": (base_date + timedelta(days=5)).isoformat(),
    })
    assert resp.status_code == 200
    assert resp.json()["count"] == 0


def test_find_duplicates_isolated():
    """Não deteta despesas de outro user."""
    client_a = TestClient(app)
    client_b = TestClient(app)
    _register_and_login(client_a, unique_email("dup4a"))
    _register_and_login(client_b, unique_email("dup4b"))

    base_date = date(2026, 11, 15)
    _create_expense(client_a, "Starbucks", "5.50", base_date)

    # User B verifica - não deve ver despesa de A
    resp = client_b.get("/api/expenses/check-duplicate", params={
        "merchant": "Starbucks",
        "amount": "5.50",
        "expense_date": base_date.isoformat(),
    })
    assert resp.status_code == 200
    assert resp.json()["count"] == 0


def test_check_duplicate_endpoint():
    """GET /check-duplicate devolve lista correta."""
    client = TestClient(app)
    _register_and_login(client, unique_email("dup5"))

    base_date = date(2026, 11, 15)
    _create_expense(client, "Mercado", "50.00", base_date)
    _create_expense(client, "Mercado Central", "52.00", base_date - timedelta(days=1))  # semelhante

    resp = client.get("/api/expenses/check-duplicate", params={
        "merchant": "Mercado",
        "amount": "51.00",  # entre 50 e 52
        "expense_date": base_date.isoformat(),
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["count"] >= 1
    assert len(data["duplicates"]) >= 1


def test_preview_includes_duplicates():
    """Preview devolve duplicates no payload."""
    client = TestClient(app)
    _register_and_login(client, unique_email("dup6"))

    base_date = date(2026, 11, 15)
    _create_expense(client, "Starbucks", "5.50", base_date)

    # Mock da IA
    import app.routers.expenses as expenses_router
    original_extract = expenses_router.extract_from_text

    try:
        expenses_router.extract_from_text = lambda texto: ExpenseExtract(
            merchant="Starbucks", amount=Decimal("5.50"), category="Alimentação", expense_date=base_date,
        )

        resp = client.post("/api/expenses/preview/texto", json={"texto": "Starbucks 5.50€"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["duplicates"] is not None
        assert len(data["duplicates"]) == 1
        assert data["warning"] is not None
        assert "⚠️" in data["warning"]
    finally:
        expenses_router.extract_from_text = original_extract


def test_preview_no_duplicates_no_warning():
    """Preview sem duplicados não devolve warning."""
    client = TestClient(app)
    _register_and_login(client, unique_email("dup7"))

    import app.routers.expenses as expenses_router
    original_extract = expenses_router.extract_from_text

    try:
        expenses_router.extract_from_text = lambda texto: ExpenseExtract(
            merchant="Novo Local", amount=Decimal("10.00"), category="Outros", expense_date=date(2026, 11, 20),
        )

        resp = client.post("/api/expenses/preview/texto", json={"texto": "Novo Local 10€"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["duplicates"] == []
        assert data["warning"] is None
    finally:
        expenses_router.extract_from_text = original_extract
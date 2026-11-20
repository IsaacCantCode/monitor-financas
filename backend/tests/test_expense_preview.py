"""Testes para preview de despesas (Fase 4)."""

import pytest
from datetime import date
from decimal import Decimal
from uuid import uuid4
from fastapi.testclient import TestClient

from app.main import app
from app.routers import expenses as expenses_router
from app.schemas import ExpenseExtract
from app.ai import AIExtractionError


@pytest.fixture
def auth_client(monkeypatch):
    """TestClient com utilizador autenticado via cookie."""
    def fake_db():
        yield None

    def fake_save(db, extracted, source, raw_input, user_id, account_id=None, notes=None):
        return {
            "id": str(uuid4()),
            "merchant": extracted.merchant,
            "amount": extracted.amount,
            "currency": "EUR",
            "expense_date": extracted.expense_date.isoformat(),
            "category": extracted.category,
            "source": source,
            "raw_input": raw_input,
            "account_id": account_id,
            "notes": notes,
            "created_at": "2026-11-20T10:00:00+00:00",
        }

    def fake_find_duplicates(*args, **kwargs):
        return []

    from app.deps import get_current_user
    from app.db import get_db
    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = lambda: {"id": str(uuid4()), "email": "test@test.pt"}
    monkeypatch.setattr(expenses_router, "_save", fake_save)
    monkeypatch.setattr(expenses_router, "_find_duplicates", fake_find_duplicates)
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_preview_texto_does_not_create(auth_client, monkeypatch):
    """POST /preview/texto → 200, NÃO cria despesa na BD (mock não é chamado)."""
    save_called = {"count": 0}
    def fake_save(*args, **kwargs):
        save_called["count"] += 1
        return {
            "id": str(uuid4()),
            "merchant": "Teste",
            "amount": Decimal("10.00"),
            "currency": "EUR",
            "expense_date": "2026-11-20",
            "category": "Alimentação",
            "source": "texto",
            "raw_input": "teste",
            "account_id": None,
            "notes": None,
            "created_at": "2026-11-20T10:00:00+00:00",
        }

    monkeypatch.setattr(expenses_router, "extract_from_text", lambda texto: ExpenseExtract(
        merchant="Café", amount=Decimal("12.50"), category="Alimentação", expense_date=date(2026, 11, 20),
    ))
    monkeypatch.setattr(expenses_router, "_save", fake_save)

    response = auth_client.post("/api/expenses/preview/texto", json={"texto": "Almoço 12.50€"})
    assert response.status_code == 200
    assert save_called["count"] == 0  # _save NÃO chamado


def test_preview_texto_returns_parsed_data(auth_client, monkeypatch):
    """Preview devolve merchant, amount, category corretos."""
    monkeypatch.setattr(expenses_router, "extract_from_text", lambda texto: ExpenseExtract(
        merchant="Starbucks", amount=Decimal("5.50"), category="Alimentação", expense_date=date(2026, 11, 15),
    ))

    response = auth_client.post("/api/expenses/preview/texto", json={"texto": "Café 5.50€"})
    assert response.status_code == 200
    data = response.json()
    assert data["merchant"] == "Starbucks"
    assert data["amount"] == "5.50"
    assert data["category"] == "Alimentação"
    assert data["source"] == "texto"
    assert data["raw_input"] == "Café 5.50€"
    assert data["duplicates"] == []
    assert data["warning"] is None


def test_preview_foto_does_not_create(auth_client, monkeypatch):
    """POST /preview/foto → 200, NÃO cria despesa na BD."""
    save_called = {"count": 0}
    def fake_save(*args, **kwargs):
        save_called["count"] += 1

    monkeypatch.setattr(expenses_router, "extract_from_image", lambda data, mime: ExpenseExtract(
        merchant="Restaurante", amount=Decimal("25.00"), category="Alimentação", expense_date=date(2026, 11, 10),
    ))
    monkeypatch.setattr(expenses_router, "_save", fake_save)

    response = auth_client.post(
        "/api/expenses/preview/foto",
        files={"file": ("test.jpg", b"fake image data", "image/jpeg")},
    )
    assert response.status_code == 200
    assert save_called["count"] == 0


def test_preview_texto_too_long(auth_client):
    """Texto > 500 chars → 422 (Pydantic validation)."""
    long_text = "a" * 501
    response = auth_client.post("/api/expenses/preview/texto", json={"texto": long_text})
    assert response.status_code == 422


def test_preview_texto_empty(auth_client):
    """Texto vazio → 422 (Pydantic validation)."""
    response = auth_client.post("/api/expenses/preview/texto", json={"texto": ""})
    assert response.status_code == 422


def test_preview_requires_auth(client):
    """Sem cookie → 401."""
    response = client.post("/api/expenses/preview/texto", json={"texto": "teste"})
    assert response.status_code == 401

    response = client.post("/api/expenses/preview/foto", files={"file": ("t.jpg", b"fake", "image/jpeg")})
    assert response.status_code == 401


def test_preview_foto_wrong_type(auth_client):
    """Ficheiro tipo inválido → 400."""
    response = auth_client.post(
        "/api/expenses/preview/foto",
        files={"file": ("test.gif", b"GIF89a", "image/gif")},
    )
    assert response.status_code == 400


def test_preview_foto_too_large(auth_client, monkeypatch):
    """Ficheiro > 5MB → 413 sem chamar IA."""
    def should_not_run(data, mime):
        raise AssertionError("IA não devia ser chamada para ficheiros grandes")
    monkeypatch.setattr(expenses_router, "extract_from_image", should_not_run)
    big = b"0" * (6 * 1024 * 1024)  # 6MB
    response = auth_client.post(
        "/api/expenses/preview/foto",
        files={"file": ("test.jpg", big, "image/jpeg")},
    )
    assert response.status_code == 413
from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.ai import AIExtractionError
from app.db import get_db
from app.main import app
from app.routers import expenses as expenses_router
from app.schemas import ExpenseExtract


@pytest.fixture
def client(monkeypatch):
    def fake_db():
        yield None  # a base de dados é substituída por _save no teste

    def fake_save(db, extracted, source, raw_input):
        return {
            "id": str(uuid4()), "merchant": extracted.merchant, "amount": extracted.amount,
            "currency": "EUR", "expense_date": extracted.expense_date.isoformat(),
            "category": extracted.category, "source": source,
            "created_at": "2026-11-15T10:00:00+00:00",
        }

    app.dependency_overrides[get_db] = fake_db
    monkeypatch.setattr(expenses_router, "_save", fake_save)
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_text_expense_creates_record(client, monkeypatch):
    monkeypatch.setattr(expenses_router, "extract_from_text", lambda texto: ExpenseExtract(
        merchant="Café", amount=Decimal("12.50"), category="Alimentação", expense_date=date(2026, 11, 15),
    ))
    response = client.post("/api/expenses/texto", json={"texto": "Almoço 12.50€"})
    assert response.status_code == 201
    assert response.json()["source"] == "texto"


def test_text_expense_ai_failure_returns_422(client, monkeypatch):
    def fail(texto):
        raise AIExtractionError("erro")
    monkeypatch.setattr(expenses_router, "extract_from_text", fail)
    assert client.post("/api/expenses/texto", json={"texto": "???"}).status_code == 422


def test_text_too_long_is_rejected(client):
    assert client.post("/api/expenses/texto", json={"texto": "a" * 301}).status_code == 422


def test_photo_wrong_type_returns_400(client):
    response = client.post("/api/expenses/foto", files={"file": ("a.gif", b"GIF89a", "image/gif")})
    assert response.status_code == 400


def test_photo_too_large_returns_413_without_calling_ai(client, monkeypatch):
    def should_not_run(data, mime):
        raise AssertionError("A IA não devia ser chamada para ficheiros grandes")
    monkeypatch.setattr(expenses_router, "extract_from_image", should_not_run)
    big = b"0" * (5 * 1024 * 1024 + 1)
    response = client.post("/api/expenses/foto", files={"file": ("t.png", big, "image/png")})
    assert response.status_code == 413

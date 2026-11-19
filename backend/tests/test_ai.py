from datetime import date
from decimal import Decimal

import pytest

from app import ai
from app.ai import AIExtractionError, extract_from_text


def fake_chat(response: dict):
    """Substitui a chamada real à OpenAI: nenhum pedido é feito na rede."""

    def _chat_json(messages, temperature):
        return response

    return _chat_json


def test_extracts_valid_expense(monkeypatch):
    monkeypatch.setattr(ai, "_chat_json", fake_chat({
        "merchant": "Café Central", "amount": 12.5, "currency": "EUR",
        "expense_date": "2026-11-10", "category": "Alimentação",
    }))
    result = extract_from_text("Almoço 12.50€")
    assert result.amount == Decimal("12.5")
    assert result.category == "Alimentação"
    assert result.expense_date == date(2026, 11, 10)


def test_invalid_category_falls_back_to_outros(monkeypatch):
    monkeypatch.setattr(ai, "_chat_json", fake_chat({"amount": 5, "category": "Viagens"}))
    assert extract_from_text("Bilhete").category == "Outros"


def test_missing_date_uses_today(monkeypatch):
    monkeypatch.setattr(ai, "_chat_json", fake_chat({"merchant": "Padaria", "amount": 2}))
    assert extract_from_text("Pão").expense_date == date.today()


def test_missing_amount_is_rejected(monkeypatch):
    # Nunca inventar valores: sem montante, a extração falha
    monkeypatch.setattr(ai, "_chat_json", fake_chat({"merchant": "Loja", "amount": None}))
    with pytest.raises(AIExtractionError):
        extract_from_text("Compra")


def test_invalid_amount_is_rejected(monkeypatch):
    monkeypatch.setattr(ai, "_chat_json", fake_chat({"amount": -3}))
    with pytest.raises(AIExtractionError):
        extract_from_text("Erro")


def test_non_eur_currency_is_rejected(monkeypatch):
    monkeypatch.setattr(ai, "_chat_json", fake_chat({"merchant": "Loja", "amount": 20, "currency": "USD"}))
    with pytest.raises(AIExtractionError):
        extract_from_text("Compra 20 dólares")

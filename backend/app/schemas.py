from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# Categorias permitidas (nomes em português, como pedido na especificação)
CATEGORIES = ("Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros")


class ExpenseExtract(BaseModel):
    """Resultado da extração da IA, já validado antes de ser gravado."""

    merchant: str | None = None
    amount: Decimal | None = Field(default=None, ge=0)
    currency: str = "EUR"
    expense_date: date | None = None
    category: str = "Outros"

    @field_validator("category", mode="before")
    @classmethod
    def normalize_category(cls, value: object) -> str:
        # Categoria fora da lista -> "Outros", em vez de rejeitar a despesa
        return value if value in CATEGORIES else "Outros"


class TextExpenseIn(BaseModel):
    texto: str = Field(min_length=1, max_length=300)


class ExpenseOut(BaseModel):
    id: UUID
    merchant: str
    amount: Decimal
    currency: str
    expense_date: date
    category: str
    source: str
    created_at: datetime


class SummaryOut(BaseModel):
    totais_por_categoria: dict[str, float]
    sugestoes: list[str]


class Suggestions(BaseModel):
    sugestoes: list[str] = Field(default_factory=list)

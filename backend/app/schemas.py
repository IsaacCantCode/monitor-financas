from datetime import date, datetime
from decimal import Decimal
from uuid import UUID
from typing import Literal

from pydantic import BaseModel, Field, field_validator, EmailStr, ConfigDict

# Categorias permitidas (nomes em português, como pedido na especificação)
CATEGORIES = ("Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros")

INCOME_CATEGORIES = ("Salário", "Freelance", "Investimentos", "Rendas", "Outros")
INCOME_FREQUENCIES = ("mensal", "anual", "pontual")
ACCOUNT_TYPES = ("corrente", "poupanca", "investimento", "credito")

RECURRING_FREQUENCIES = ("mensal", "trimestral", "semestral", "anual")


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
    account_id: UUID | None = None
    notes: str | None = None


class ExpenseOut(BaseModel):
    id: UUID
    merchant: str
    amount: Decimal
    currency: str
    expense_date: date
    category: str
    source: str
    raw_input: str | None = None
    account_id: UUID | None = None
    notes: str | None = None
    created_at: datetime


# =============================================================================
# FASE 4 — PREVIEW / CONFIRM / DUPLICADOS
# =============================================================================

class ExpensePreviewOut(BaseModel):
    """Dados extraídos da IA para revisão do utilizador (não gravados na BD)."""
    merchant: str
    amount: Decimal
    currency: str
    expense_date: date
    category: str
    source: str  # foto|texto
    raw_input: str | None = None
    duplicates: list[ExpenseOut] = []  # despesas semelhantes encontradas
    warning: str | None = None  # mensagem se duplicado


class ExpenseConfirmIn(BaseModel):
    """Dados para confirmação e gravação da despesa."""
    merchant: str = Field(min_length=1, max_length=200)
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    currency: str = Field(default="EUR", pattern="^EUR$")
    expense_date: date
    category: Literal["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"]
    account_id: UUID | None = None
    notes: str | None = None
    source: str  # foto|texto|chat|extrato
    raw_input: str | None = None


class DuplicateCheckOut(BaseModel):
    """Resultado da verificação de duplicados."""
    duplicates: list[ExpenseOut]
    count: int


class ExpenseUpdate(BaseModel):
    merchant: str | None = Field(default=None, min_length=1, max_length=200)
    amount: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    expense_date: date | None = None
    category: Literal["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"] | None = None
    account_id: UUID | None = None
    notes: str | None = None


# =============================================================================
# RENDIMENTOS (INCOMES)
# =============================================================================

class IncomeBase(BaseModel):
    source: str = Field(min_length=1, max_length=100)
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    currency: str = Field(default="EUR", pattern="^EUR$")
    frequency: Literal["mensal", "anual", "pontual"]
    income_date: date
    category: Literal["Salário", "Freelance", "Investimentos", "Rendas", "Outros"]
    notes: str | None = None
    account_id: UUID | None = None


class IncomeCreate(IncomeBase):
    pass


class IncomeOut(IncomeBase):
    id: UUID
    created_at: datetime


# =============================================================================
# CONTAS / POUPANÇAS (ACCOUNTS)
# =============================================================================

class AccountBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    type: Literal["corrente", "poupanca", "investimento", "credito"]
    balance_inicial: Decimal = Field(default=0, max_digits=12, decimal_places=2)
    currency: str = Field(default="EUR", pattern="^EUR$")
    is_asset: bool = True


class AccountCreate(AccountBase):
    pass


class AccountOut(AccountBase):
    id: UUID
    updated_at: datetime
    saldo_atual: Decimal  # calculado no backend, não na BD


# =============================================================================
# DESPESAS FIXAS / RECORRENTES
# =============================================================================

class RecurringExpenseBase(BaseModel):
    merchant: str = Field(min_length=1, max_length=200)
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    currency: str = Field(default="EUR", pattern="^EUR$")
    category: Literal["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"]
    frequency: Literal["mensal", "trimestral", "semestral", "anual"]
    start_date: date
    end_date: date | None = None
    notes: str | None = None
    active: bool = True


class RecurringExpenseCreate(RecurringExpenseBase):
    pass


class RecurringExpenseUpdate(BaseModel):
    merchant: str | None = Field(default=None, min_length=1, max_length=200)
    amount: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    currency: str | None = Field(default=None, pattern="^EUR$")
    category: Literal["Alimentação", "Transporte", "Lazer", "Saúde", "Compras", "Outros"] | None = None
    frequency: Literal["mensal", "trimestral", "semestral", "anual"] | None = None
    start_date: date | None = None
    end_date: date | None = None
    notes: str | None = None
    active: bool | None = None


class RecurringExpenseOut(RecurringExpenseBase):
    id: UUID
    created_at: datetime
    updated_at: datetime


class RecurringExpenseSummary(BaseModel):
    total_mensal: Decimal
    total_anual: Decimal
    por_frequencia: dict[str, Decimal]
    por_categoria: dict[str, Decimal]
    count_ativas: int


# =============================================================================
# CONTAS - SUMMARY COM SALDO DERIVADO
# =============================================================================

class AccountSummaryItem(BaseModel):
    id: UUID
    name: str
    type: str
    balance_inicial: Decimal
    total_rendimentos: Decimal
    total_despesas: Decimal
    saldo_atual: Decimal
    is_asset: bool


class AccountSummary(BaseModel):
    contas: list[AccountSummaryItem]
    total_ativos: Decimal
    total_passivos: Decimal
    patrimonio_liquido: Decimal


# =============================================================================
# RESUMO FINANCEIRO COMPLETO
# =============================================================================

class SummaryOut(BaseModel):
    totais_por_categoria: dict[str, float]
    sugestoes: list[str]


class ResumoFinanceiro(BaseModel):
    periodo: str
    total_rendimento: Decimal
    total_despesas: Decimal
    poupanca: Decimal
    taxa_poupanca: float
    por_categoria_despesa: dict[str, Decimal]
    por_fonte_rendimento: dict[str, Decimal]
    patrimonio_liquido: Decimal
    total_ativos: Decimal
    total_passivos: Decimal
    # Encargos fixos
    encargos_fixos_mensal: Decimal = Field(default=0)
    encargos_fixos_anual: Decimal = Field(default=0)
    ratio_fixos_rendimento: float = Field(default=0.0)
    despesas_variaveis: Decimal = Field(default=0)


class Suggestions(BaseModel):
    sugestoes: list[str] = Field(default_factory=list)


# =============================================================================
# AUTH
# =============================================================================

class UserBase(BaseModel):
    email: EmailStr


class UserCreate(UserBase):
    password: str


class UserOut(UserBase):
    id: UUID
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class TokenWithUser(BaseModel):
    access_token: str
    token_type: str
    user: UserOut


# =============================================================================
# PERFIL
# =============================================================================

class PasswordUpdate(BaseModel):
    old_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)


# =============================================================================
# FASE 11 — COMPARAÇÃO DE PERÍODOS
# =============================================================================

class PeriodoComparacao(BaseModel):
    inicio: str
    fim: str
    total: float


class VariacaoCategoria(BaseModel):
    atual: float
    anterior: float
    delta_abs: float
    delta_pct: float


class ComparacaoOut(BaseModel):
    periodo: str
    periodo_atual: PeriodoComparacao
    periodo_anterior: PeriodoComparacao
    delta_total: float
    delta_total_pct: float
    por_categoria: dict[str, VariacaoCategoria]


# =============================================================================
# FASE 12 — ORÇAMENTOS (US-19)
# =============================================================================

class BudgetBase(BaseModel):
    category: Literal["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"]
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    period: Literal["mensal", "trimestral", "anual"] = "mensal"


class BudgetCreate(BudgetBase):
    pass


class BudgetOut(BudgetBase):
    id: UUID
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class BudgetStatus(BaseModel):
    budget_id: UUID
    category: str
    limit: Decimal
    spent: Decimal
    remaining: Decimal
    pct_used: float
    status: str  # 'ok', 'warning', 'exceeded'


class BudgetStatusList(BaseModel):
    budgets: list[BudgetStatus]
    total_limit: Decimal
    total_spent: Decimal


# =============================================================================
# FASE 12 — ALERTAS (US-18)
# =============================================================================

class SpendingAlertBase(BaseModel):
    budget_id: UUID
    threshold_pct: Literal[80, 100] = 80


class SpendingAlertCreate(SpendingAlertBase):
    pass


class SpendingAlertOut(SpendingAlertBase):
    id: UUID
    is_active: bool
    last_triggered_at: datetime | None
    model_config = ConfigDict(from_attributes=True)


class ActiveAlert(BaseModel):
    budget_id: UUID
    category: str
    limit: Decimal
    spent: Decimal
    pct_used: float
    threshold_pct: int
    message: str


# --- FASE 12 — PREVISÕES (US-20) ---
class ForecastMonth(BaseModel):
    mes: str
    previsto: float
    real: float | None = None


class PrevisaoResponse(BaseModel):
    categoria: str
    media_movel_3m: float
    previsao_proximo_mes: float
    historico: list[ForecastMonth]
    total_previsao: float
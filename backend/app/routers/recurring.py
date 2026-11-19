from decimal import Decimal
from datetime import date
from uuid import UUID
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.schemas import (
    RecurringExpenseCreate,
    RecurringExpenseUpdate,
    RecurringExpenseOut,
    RecurringExpenseSummary,
)

router = APIRouter()

FREQUENCY_TO_MONTHLY = {
    "mensal": Decimal("1"),
    "trimestral": Decimal("1") / Decimal("3"),
    "semestral": Decimal("1") / Decimal("6"),
    "anual": Decimal("1") / Decimal("12"),
}

FREQUENCY_TO_ANNUAL = {
    "mensal": Decimal("12"),
    "trimestral": Decimal("4"),
    "semestral": Decimal("2"),
    "anual": Decimal("1"),
}


def _normalize_to_monthly(amount: Decimal, frequency: str) -> Decimal:
    """Converte valor para equivalente mensal."""
    return amount * FREQUENCY_TO_MONTHLY.get(frequency, Decimal("1"))


def _normalize_to_annual(amount: Decimal, frequency: str) -> Decimal:
    """Converte valor para equivalente anual."""
    return amount * FREQUENCY_TO_ANNUAL.get(frequency, Decimal("1"))


def _is_active_and_valid(row: dict, today: date) -> bool:
    """Verifica se a despesa recorrente está ativa e válida para a data atual."""
    if not row.get("active", True):
        return False
    start_date = row.get("start_date")
    if start_date and start_date > today:
        return False
    end_date = row.get("end_date")
    if end_date and end_date < today:
        return False
    return True


@router.post("/recurring", response_model=RecurringExpenseOut, status_code=201)
def create_recurring_expense(
    data: RecurringExpenseCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> RecurringExpenseOut:
    """Criar uma nova despesa fixa/recorrente."""
    payload = data.model_dump()
    payload["user_id"] = str(current_user["id"])
    row = db.execute(
        text("""
            INSERT INTO recurring_expenses
            (merchant, amount, currency, category, frequency, start_date, end_date, notes, active, user_id)
            VALUES (:merchant, :amount, :currency, :category, :frequency, :start_date, :end_date, :notes, :active, :user_id)
            RETURNING id, merchant, amount, currency, category, frequency, start_date, end_date, notes, active, created_at, updated_at
        """),
        payload,
    ).mappings().one()
    db.commit()
    return RecurringExpenseOut(**dict(row))


@router.get("/recurring", response_model=list[RecurringExpenseOut])
def list_recurring_expenses(
    active: bool | None = Query(default=None, description="Filtrar apenas ativas/inativas"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[RecurringExpenseOut]:
    """Listar despesas fixas, com filtro opcional por ativas."""
    where_clause = "WHERE user_id = :uid"
    params = {"uid": str(current_user["id"])}
    if active is not None:
        where_clause += " AND active = :active"
        params["active"] = active

    rows = db.execute(
        text(f"""
            SELECT id, merchant, amount, currency, category, frequency, start_date, end_date, notes, active, created_at, updated_at
            FROM recurring_expenses
            {where_clause}
            ORDER BY created_at DESC
        """),
        params,
    ).mappings().all()
    return [RecurringExpenseOut(**dict(row)) for row in rows]


@router.get("/recurring/summary", response_model=RecurringExpenseSummary)
def get_recurring_summary(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> RecurringExpenseSummary:
    """Resumo normalizado de despesas fixas ativas (mensal e anual)."""
    today = date.today()

    rows = db.execute(
        text("""
            SELECT id, merchant, amount, currency, category, frequency, start_date, end_date, active
            FROM recurring_expenses
            WHERE user_id = :uid AND active = TRUE
        """),
        {"uid": str(current_user["id"])},
    ).mappings().all()

    total_mensal = Decimal("0")
    total_anual = Decimal("0")
    por_frequencia: dict[str, Decimal] = {}
    por_categoria: dict[str, Decimal] = {}
    count_ativas = 0

    for row in rows:
        if not _is_active_and_valid(row, today):
            continue

        amount = Decimal(str(row["amount"]))
        frequency = row["frequency"]
        category = row["category"]

        mensal = _normalize_to_monthly(amount, frequency)
        anual = _normalize_to_annual(amount, frequency)

        total_mensal += mensal
        total_anual += anual
        count_ativas += 1

        por_frequencia[frequency] = por_frequencia.get(frequency, Decimal("0")) + mensal
        por_categoria[category] = por_categoria.get(category, Decimal("0")) + mensal

    return RecurringExpenseSummary(
        total_mensal=total_mensal,
        total_anual=total_anual,
        por_frequencia=por_frequencia,
        por_categoria=por_categoria,
        count_ativas=count_ativas,
    )


@router.get("/recurring/{expense_id}", response_model=RecurringExpenseOut)
def get_recurring_expense(
    expense_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> RecurringExpenseOut:
    """Obter uma despesa fixa por ID."""
    row = db.execute(
        text("""
            SELECT id, merchant, amount, currency, category, frequency, start_date, end_date, notes, active, created_at, updated_at
            FROM recurring_expenses
            WHERE id = :id AND user_id = :uid
        """),
        {"id": str(expense_id), "uid": str(current_user["id"])},
    ).mappings().first()

    if not row:
        raise HTTPException(status_code=404, detail="Despesa fixa não encontrada")

    return RecurringExpenseOut(**dict(row))


@router.put("/recurring/{expense_id}", response_model=RecurringExpenseOut)
def update_recurring_expense(
    expense_id: UUID,
    data: RecurringExpenseUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> RecurringExpenseOut:
    """Atualizar uma despesa fixa (campos parciais)."""
    update_data = data.model_dump(exclude_unset=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="Nenhum campo para atualizar")

    set_clauses = []
    params = {"id": str(expense_id), "uid": str(current_user["id"])}
    for key, value in update_data.items():
        set_clauses.append(f"{key} = :{key}")
        params[key] = value

    row = db.execute(
        text(f"""
            UPDATE recurring_expenses
            SET {", ".join(set_clauses)}, updated_at = NOW()
            WHERE id = :id AND user_id = :uid
            RETURNING id, merchant, amount, currency, category, frequency, start_date, end_date, notes, active, created_at, updated_at
        """),
        params,
    ).mappings().first()

    if not row:
        raise HTTPException(status_code=404, detail="Despesa fixa não encontrada")

    db.commit()
    return RecurringExpenseOut(**dict(row))


@router.delete("/recurring/{expense_id}", status_code=204)
def delete_recurring_expense(
    expense_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> None:
    """Apagar uma despesa fixa permanentemente."""
    result = db.execute(
        text("DELETE FROM recurring_expenses WHERE id = :id AND user_id = :uid"),
        {"id": str(expense_id), "uid": str(current_user["id"])},
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Despesa fixa não encontrada")
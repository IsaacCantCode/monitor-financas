from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.schemas import (
    BudgetCreate,
    BudgetOut,
    BudgetStatus,
    BudgetStatusList,
)

router = APIRouter()

# Períodos para cálculos de status
PERIOD_MAP = {
    "mensal": "1 month",
    "trimestral": "3 months",
    "anual": "1 year",
}


def _get_period_start(period: str) -> str:
    """Retorna o início do período atual baseado no tipo."""
    interval = PERIOD_MAP.get(period, "1 month")
    return f"DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '{interval}' + INTERVAL '{interval}'"


def _period_to_month_start(period: str) -> date:
    """Converte o período (mensal/trimestral/anual) para o primeiro dia do período atual."""
    today = date.today()
    if period == "mensal":
        return today.replace(day=1)
    elif period == "trimestral":
        # Primeiro dia do trimestre atual
        quarter = (today.month - 1) // 3
        first_month = quarter * 3 + 1
        return today.replace(month=first_month, day=1)
    elif period == "anual":
        return today.replace(month=1, day=1)
    else:
        return today.replace(day=1)


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def create_budget(
    payload: BudgetCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """Cria um novo orçamento para o user."""
    try:
        month_start = _period_to_month_start(payload.period)
        row = db.execute(
            text("""
                INSERT INTO budgets (user_id, category, amount, month)
                VALUES (:user_id, :category, :amount, :month)
                RETURNING id, category, amount, month, created_at, updated_at
            """),
            {
                "user_id": str(current_user["id"]),
                "category": payload.category,
                "amount": str(payload.amount),
                "month": month_start,
            },
        ).mappings().one()
        db.commit()
        result = dict(row)
        # Convert month date back to period string for response
        result["period"] = payload.period
        return result
    except Exception as e:
        db.rollback()
        if "unique constraint" in str(e).lower() or "duplicate key" in str(e).lower():
            raise HTTPException(400, "Já existe um orçamento para esta categoria e período")
        raise HTTPException(400, "Erro ao criar orçamento")


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Lista todos os orçamentos do user."""
    rows = db.execute(
        text("""
            SELECT id, category, amount, month, created_at, updated_at
            FROM budgets
            WHERE user_id = :uid
            ORDER BY category
        """),
        {"uid": current_user["id"]},
    ).mappings().all()
    result = []
    for row in rows:
        r = dict(row)
        # Convert month date to period string
        month_date = r["month"]
        if month_date.day == 1 and month_date.month == 1:
            r["period"] = "anual"
        elif month_date.day == 1 and month_date.month in [1, 4, 7, 10]:
            r["period"] = "trimestral"
        else:
            r["period"] = "mensal"
        del r["month"]
        result.append(r)
    return result


@router.put("/{budget_id}", response_model=BudgetOut)
def update_budget(
    budget_id: UUID,
    payload: BudgetCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """Atualiza um orçamento existente."""
    # Verificar se o budget pertence ao user
    existing = db.execute(
        text("SELECT id FROM budgets WHERE id = :id AND user_id = :uid"),
        {"id": str(budget_id), "uid": current_user["id"]},
    ).first()
    if not existing:
        raise HTTPException(404, "Orçamento não encontrado")

    try:
        month_start = _period_to_month_start(payload.period)
        row = db.execute(
            text("""
                UPDATE budgets
                SET category = :category, amount = :amount, month = :month, updated_at = NOW()
                WHERE id = :id AND user_id = :uid
                RETURNING id, category, amount, month, created_at, updated_at
            """),
            {
                "id": str(budget_id),
                "uid": current_user["id"],
                "category": payload.category,
                "amount": str(payload.amount),
                "month": month_start,
            },
        ).mappings().one()
        db.commit()
        result = dict(row)
        result["period"] = payload.period
        return result
    except Exception as e:
        db.rollback()
        if "unique constraint" in str(e).lower() or "duplicate key" in str(e).lower():
            raise HTTPException(400, "Já existe um orçamento para esta categoria e período")
        raise HTTPException(400, "Erro ao atualizar orçamento")


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(
    budget_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> None:
    """Apaga um orçamento."""
    result = db.execute(
        text("DELETE FROM budgets WHERE id = :id AND user_id = :uid"),
        {"id": str(budget_id), "uid": current_user["id"]},
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(404, "Orçamento não encontrado")


@router.get("/status", response_model=BudgetStatusList)
def get_budget_status(
    periodo: str = Query(default="mensal", pattern="^(mensal|trimestral|anual)$"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Devolve o status de todos os orçamentos do user para o período especificado.
    Calcula gasto real vs limite e classifica como ok/warning/exceeded.
    Usa janela rolling (últimos N dias) consistente com /resumo-financeiro.
    """
    # Buscar todos os orçamentos do user (não filtrar por month, pois o período é passado como parâmetro)
    budgets_rows = db.execute(
        text("""
            SELECT id, category, amount, month
            FROM budgets
            WHERE user_id = :uid
            ORDER BY category
        """),
        {"uid": current_user["id"]},
    ).mappings().all()

    if not budgets_rows:
        return {
            "budgets": [],
            "total_limit": Decimal("0"),
            "total_spent": Decimal("0"),
        }

    # Mapear período para intervalo rolling (consistente com PERIOD_MAP do summary)
    period_intervals = {
        "mensal": "30 days",
        "trimestral": "90 days",
        "anual": "365 days",
    }
    interval = period_intervals.get(periodo, "30 days")

    budget_statuses = []
    total_limit = Decimal("0")
    total_spent = Decimal("0")

    for b in budgets_rows:
        budget_id = b["id"]
        category = b["category"]
        limit = Decimal(str(b["amount"]))

        # Calcular gasto no período rolling para esta categoria
        spent_row = db.execute(
            text(f"""
                SELECT COALESCE(SUM(amount), 0) as total
                FROM expenses
                WHERE user_id = :uid
                  AND category = :category
                  AND expense_date >= CURRENT_DATE - INTERVAL '{interval}'
            """),
            {"uid": current_user["id"], "category": category},
        ).mappings().one()

        spent = Decimal(str(spent_row["total"]))
        remaining = limit - spent
        pct_used = float((spent / limit * 100) if limit > 0 else 0)

        if pct_used >= 100:
            status_str = "exceeded"
        elif pct_used >= 80:
            status_str = "warning"
        else:
            status_str = "ok"

        budget_statuses.append(BudgetStatus(
            budget_id=budget_id,
            category=category,
            limit=limit,
            spent=spent,
            remaining=remaining,
            pct_used=round(pct_used, 1),
            status=status_str,
        ))

        total_limit += limit
        total_spent += spent

    return BudgetStatusList(
        budgets=budget_statuses,
        total_limit=total_limit,
        total_spent=total_spent,
    )
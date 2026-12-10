from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.schemas import (
    ActiveAlert,
    SpendingAlertCreate,
    SpendingAlertOut,
)

router = APIRouter()

# Períodos para cálculos (rolling windows, consistente com budgets router)
PERIOD_MAP = {
    "mensal": "30 days",
    "trimestral": "90 days",
    "anual": "365 days",
}

# Mapear month date para period string
def _month_to_period(month_date) -> str:
    """Converte month date (primeiro dia do mês) para period string."""
    if month_date.day == 1 and month_date.month == 1:
        return "anual"
    elif month_date.day == 1 and month_date.month in [1, 4, 7, 10]:
        return "trimestral"
    else:
        return "mensal"


@router.post("", response_model=SpendingAlertOut, status_code=status.HTTP_201_CREATED)
def create_alert(
    payload: SpendingAlertCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """Cria um novo alerta para um orçamento."""
    # Verificar se o budget pertence ao user
    budget = db.execute(
        text("SELECT id, category, amount, month FROM budgets WHERE id = :id AND user_id = :uid"),
        {"id": str(payload.budget_id), "uid": current_user["id"]},
    ).mappings().first()
    if not budget:
        raise HTTPException(400, "Orçamento não encontrado")

    try:
        row = db.execute(
            text("""
                INSERT INTO spending_alerts (user_id, budget_id, threshold_pct)
                VALUES (:user_id, :budget_id, :threshold_pct)
                RETURNING id, budget_id, threshold_pct, is_active, last_triggered_at, created_at
            """),
            {
                "user_id": str(current_user["id"]),
                "budget_id": str(payload.budget_id),
                "threshold_pct": payload.threshold_pct,
            },
        ).mappings().one()
        db.commit()
        return dict(row)
    except Exception as e:
        db.rollback()
        if "unique constraint" in str(e).lower() or "duplicate key" in str(e).lower():
            raise HTTPException(400, "Já existe um alerta para este orçamento e threshold")
        raise HTTPException(400, "Erro ao criar alerta")


@router.get("", response_model=list[SpendingAlertOut])
def list_alerts(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Lista todos os alertas do user."""
    rows = db.execute(
        text("""
            SELECT id, budget_id, threshold_pct, is_active, last_triggered_at, created_at
            FROM spending_alerts
            WHERE user_id = :uid
            ORDER BY created_at DESC
        """),
        {"uid": current_user["id"]},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.delete("/{alert_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alert(
    alert_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> None:
    """Apaga um alerta."""
    result = db.execute(
        text("DELETE FROM spending_alerts WHERE id = :id AND user_id = :uid"),
        {"id": str(alert_id), "uid": current_user["id"]},
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(404, "Alerta não encontrado")


@router.get("/active", response_model=list[ActiveAlert])
def get_active_alerts(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """
    Devolve alertas ativos (onde o gasto atingiu o threshold).
    Calcula o gasto atual para cada budget com alerta ativo.
    Usa janela rolling consistente com budgets router.
    """
    # Buscar alertas ativos com info do budget
    alerts_rows = db.execute(
        text("""
            SELECT sa.id, sa.budget_id, sa.threshold_pct, sa.is_active,
                   b.category, b.amount as limit, b.month
            FROM spending_alerts sa
            JOIN budgets b ON b.id = sa.budget_id
            WHERE sa.user_id = :uid
              AND sa.is_active = true
              AND b.user_id = :uid
        """),
        {"uid": current_user["id"]},
    ).mappings().all()

    active_alerts = []

    for alert in alerts_rows:
        budget_id = alert["budget_id"]
        category = alert["category"]
        limit = Decimal(str(alert["limit"]))
        threshold_pct = alert["threshold_pct"]
        month_date = alert["month"]
        period = _month_to_period(month_date)

        # Calcular gasto no período rolling do budget
        interval = PERIOD_MAP.get(period, "30 days")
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
        pct_used = float((spent / limit * 100) if limit > 0 else 0)

        # Verificar se atingiu o threshold
        if pct_used >= threshold_pct:
            message = f"Gastaste {pct_used:.0f}% do orçamento de {category} ({spent:.2f}€ de {limit:.2f}€)"
            active_alerts.append({
                "budget_id": budget_id,
                "category": category,
                "limit": limit,
                "spent": spent,
                "pct_used": round(pct_used, 1),
                "threshold_pct": threshold_pct,
                "message": message,
            })

    return active_alerts
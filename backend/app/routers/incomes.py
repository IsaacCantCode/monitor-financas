from datetime import date
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.schemas import IncomeCreate, IncomeOut
from uuid import UUID

router = APIRouter(prefix="/incomes", tags=["rendimentos"])


def _serialize(row) -> dict[str, Any]:
    """Converte row SQLAlchemy para dict compatível com IncomeOut."""
    return {
        "id": row.id,
        "source": row.source,
        "amount": Decimal(str(row.amount)),
        "currency": row.currency,
        "frequency": row.frequency,
        "income_date": row.income_date,
        "category": row.category,
        "notes": row.notes,
        "account_id": row.account_id,
        "created_at": row.created_at,
    }


@router.post("", status_code=201, response_model=IncomeOut)
def create_income(
    payload: IncomeCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    # Validar account_id se fornecido
    if payload.account_id is not None:
        account_exists = db.execute(
            text("SELECT 1 FROM accounts WHERE id = :account_id AND user_id = :uid"),
            {"account_id": str(payload.account_id), "uid": current_user["id"]},
        ).first()
        if not account_exists:
            raise HTTPException(400, "Conta inválida")

    row = db.execute(
        text("""
            INSERT INTO incomes (source, amount, currency, frequency, income_date, category, notes, user_id, account_id)
            VALUES (:source, :amount, :currency, :frequency, :income_date, :category, :notes, :user_id, :account_id)
            RETURNING id, source, amount, currency, frequency, income_date, category, notes, account_id, created_at
        """),
        {
            "source": payload.source,
            "amount": float(payload.amount),
            "currency": payload.currency,
            "frequency": payload.frequency,
            "income_date": payload.income_date,
            "category": payload.category,
            "notes": payload.notes,
            "user_id": str(current_user["id"]),
            "account_id": str(payload.account_id) if payload.account_id else None,
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.get("", response_model=list[IncomeOut])
def list_incomes(
    periodo: str = Query(default="mensal", description="Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"),
    limite: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    period_map = {
        "semanal": "7 days",
        "mensal": "30 days",
        "bimestral": "60 days",
        "trimestral": "90 days",
        "semestral": "180 days",
        "anual": "365 days",
        "todo": None,
    }
    interval = period_map.get(periodo.lower(), "30 days")

    where_clause = "WHERE user_id = :uid"
    params: dict[str, Any] = {"limite": limite, "uid": str(current_user["id"])}
    if interval:
        where_clause += " AND income_date >= CURRENT_DATE - INTERVAL :interval"
        params["interval"] = interval

    rows = db.execute(
        text(f"""
            SELECT id, source, amount, currency, frequency, income_date, category, notes, account_id, created_at
            FROM incomes
            {where_clause}
            ORDER BY income_date DESC, created_at DESC
            LIMIT :limite
        """),
        params,
    ).mappings().all()
    return [_serialize(row) for row in rows]


@router.put("/{income_id}", response_model=IncomeOut)
def update_income(
    income_id: UUID,
    payload: IncomeCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    # Validar account_id se fornecido
    if payload.account_id is not None:
        account_exists = db.execute(
            text("SELECT 1 FROM accounts WHERE id = :account_id AND user_id = :uid"),
            {"account_id": str(payload.account_id), "uid": current_user["id"]},
        ).first()
        if not account_exists:
            raise HTTPException(400, "Conta inválida")

    row = db.execute(
        text("""
            UPDATE incomes
            SET source = :source,
                amount = :amount,
                currency = :currency,
                frequency = :frequency,
                income_date = :income_date,
                category = :category,
                notes = :notes,
                account_id = :account_id
            WHERE id = :id AND user_id = :uid
            RETURNING id, source, amount, currency, frequency, income_date, category, notes, account_id, created_at
        """),
        {
            "id": str(income_id),
            "uid": str(current_user["id"]),
            "source": payload.source,
            "amount": float(payload.amount),
            "currency": payload.currency,
            "frequency": payload.frequency,
            "income_date": payload.income_date,
            "category": payload.category,
            "notes": payload.notes,
            "account_id": str(payload.account_id) if payload.account_id else None,
        },
    ).mappings().first()
    if not row:
        raise HTTPException(404, "Rendimento não encontrado")
    db.commit()
    return _serialize(row)


@router.delete("/{income_id}", status_code=204)
def delete_income(
    income_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> None:
    result = db.execute(
        text("DELETE FROM incomes WHERE id = :id AND user_id = :uid"),
        {"id": str(income_id), "uid": str(current_user["id"])},
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(404, "Rendimento não encontrado")
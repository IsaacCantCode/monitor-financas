from decimal import Decimal
from datetime import date
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.schemas import AccountCreate, AccountOut

router = APIRouter(prefix="/accounts", tags=["contas"])


def _serialize(row) -> dict[str, Any]:
    """Converte row SQLAlchemy para dict compatível com AccountOut."""
    return {
        "id": row.id,
        "name": row.name,
        "type": row.type,
        "balance": Decimal(str(row.balance)),
        "currency": row.currency,
        "is_asset": row.is_asset,
        "updated_at": row.updated_at,
    }


@router.post("", status_code=201, response_model=AccountOut)
def create_account(
    payload: AccountCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    row = db.execute(
        text("""
            INSERT INTO accounts (name, type, balance, currency, is_asset, user_id)
            VALUES (:name, :type, :balance, :currency, :is_asset, :user_id)
            RETURNING id, name, type, balance, currency, is_asset, updated_at
        """),
        {
            "name": payload.name,
            "type": payload.type,
            "balance": float(payload.balance),
            "currency": payload.currency,
            "is_asset": payload.is_asset,
            "user_id": str(current_user["id"]),
        },
    ).mappings().one()
    db.commit()
    return _serialize(row)


@router.get("", response_model=list[AccountOut])
def list_accounts(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    rows = db.execute(
        text("""
            SELECT id, name, type, balance, currency, is_asset, updated_at
            FROM accounts
            WHERE user_id = :uid
            ORDER BY type, name
        """),
        {"uid": str(current_user["id"])},
    ).mappings().all()
    return [_serialize(row) for row in rows]


@router.put("/{account_id}", response_model=AccountOut)
def update_account(
    account_id: UUID,
    payload: AccountCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    row = db.execute(
        text("""
            UPDATE accounts
            SET name = :name,
                type = :type,
                balance = :balance,
                currency = :currency,
                is_asset = :is_asset,
                updated_at = NOW()
            WHERE id = :id AND user_id = :uid
            RETURNING id, name, type, balance, currency, is_asset, updated_at
        """),
        {
            "id": str(account_id),
            "uid": str(current_user["id"]),
            "name": payload.name,
            "type": payload.type,
            "balance": float(payload.balance),
            "currency": payload.currency,
            "is_asset": payload.is_asset,
        },
    ).mappings().first()
    if not row:
        raise HTTPException(404, "Conta não encontrada")
    db.commit()
    return _serialize(row)


@router.delete("/{account_id}", status_code=204)
def delete_account(
    account_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> None:
    result = db.execute(
        text("DELETE FROM accounts WHERE id = :id AND user_id = :uid"),
        {"id": str(account_id), "uid": str(current_user["id"])},
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(404, "Conta não encontrada")


@router.get("/summary")
def get_accounts_summary(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """Retorna total de ativos, passivos e património líquido."""
    row = db.execute(
        text("""
            SELECT
                SUM(CASE WHEN is_asset THEN balance ELSE 0 END) AS total_ativos,
                SUM(CASE WHEN NOT is_asset THEN balance ELSE 0 END) AS total_passivos
            FROM accounts
            WHERE user_id = :uid
        """),
        {"uid": str(current_user["id"])},
    ).mappings().one()

    total_ativos = Decimal(str(row.total_ativos or 0))
    total_passivos = Decimal(str(row.total_passivos or 0))
    patrimonio_liquido = total_ativos - total_passivos

    return {
        "total_ativos": total_ativos,
        "total_passivos": total_passivos,
        "patrimonio_liquido": patrimonio_liquido,
    }


@router.post("/snapshot", status_code=201)
def create_net_worth_snapshot(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """Cria snapshot do património líquido atual (total_assets, total_liabilities, net_worth)."""
    today = date.today()

    row = db.execute(
        text("""
            SELECT
                SUM(CASE WHEN is_asset THEN balance ELSE 0 END) AS total_assets,
                SUM(CASE WHEN NOT is_asset THEN balance ELSE 0 END) AS total_liabilities
            FROM accounts
            WHERE user_id = :uid
        """),
        {"uid": str(current_user["id"])},
    ).mappings().one()

    total_assets = Decimal(str(row.total_assets or 0))
    total_liabilities = Decimal(str(row.total_liabilities or 0))
    net_worth = total_assets - total_liabilities

    # UPSERT: insert ou update se já existir snapshot para hoje
    # net_worth é generated column, não incluímos no INSERT/UPDATE
    db.execute(
        text("""
            INSERT INTO net_worth_snapshots (total_assets, total_liabilities, snapshot_date, user_id)
            VALUES (:total_assets, :total_liabilities, :snapshot_date, :user_id)
            ON CONFLICT (user_id, snapshot_date) DO UPDATE SET
                total_assets = EXCLUDED.total_assets,
                total_liabilities = EXCLUDED.total_liabilities
        """),
        {
            "total_assets": total_assets,
            "total_liabilities": total_liabilities,
            "snapshot_date": today,
            "user_id": str(current_user["id"]),
        },
    )
    db.commit()

    return {
        "total_ativos": total_assets,
        "total_passivos": total_liabilities,
        "patrimonio_liquido": net_worth,
        "snapshot_date": today,
    }
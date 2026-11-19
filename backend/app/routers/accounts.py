from decimal import Decimal
from datetime import date
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.schemas import AccountCreate, AccountOut, AccountSummary
from uuid import UUID
from decimal import Decimal

router = APIRouter(prefix="/accounts", tags=["contas"])


def _serialize(row) -> dict[str, Any]:
    """Converte row SQLAlchemy para dict compatível com AccountOut (com saldo_atual=balance_inicial para contas novas)."""
    balance_inicial = Decimal(str(row.balance_inicial))
    return {
        "id": row.id,
        "name": row.name,
        "type": row.type,
        "balance_inicial": balance_inicial,
        "currency": row.currency,
        "is_asset": row.is_asset,
        "updated_at": row.updated_at,
        "saldo_atual": balance_inicial,
        "total_rendimentos": Decimal("0"),
        "total_despesas": Decimal("0"),
    }


def _serialize_with_balance(row) -> dict[str, Any]:
    """Converte row SQLAlchemy para dict com saldo_atual calculado."""
    balance_inicial = Decimal(str(row.balance_inicial))
    total_rendimentos = Decimal(str(row.total_rendimentos or 0))
    total_despesas = Decimal(str(row.total_despesas or 0))
    saldo_atual = balance_inicial + total_rendimentos - total_despesas
    return {
        "id": row.id,
        "name": row.name,
        "type": row.type,
        "balance_inicial": balance_inicial,
        "currency": row.currency,
        "is_asset": row.is_asset,
        "updated_at": row.updated_at,
        "saldo_atual": saldo_atual,
        "total_rendimentos": total_rendimentos,
        "total_despesas": total_despesas,
    }


@router.post("", status_code=201, response_model=AccountOut)
def create_account(
    payload: AccountCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    row = db.execute(
        text("""
            INSERT INTO accounts (name, type, balance_inicial, currency, is_asset, user_id)
            VALUES (:name, :type, :balance_inicial, :currency, :is_asset, :user_id)
            RETURNING id, name, type, balance_inicial, currency, is_asset, updated_at
        """),
        {
            "name": payload.name,
            "type": payload.type,
            "balance_inicial": float(payload.balance_inicial),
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
            SELECT
                a.id, a.name, a.type, a.balance_inicial, a.currency, a.is_asset, a.updated_at,
                COALESCE(i.total_rendimentos, 0) AS total_rendimentos,
                COALESCE(e.total_despesas, 0) AS total_despesas
            FROM accounts a
            LEFT JOIN (
                SELECT account_id, SUM(amount) AS total_rendimentos
                FROM incomes
                WHERE user_id = :uid AND account_id IS NOT NULL
                GROUP BY account_id
            ) i ON i.account_id = a.id
            LEFT JOIN (
                SELECT account_id, SUM(amount) AS total_despesas
                FROM expenses
                WHERE user_id = :uid AND account_id IS NOT NULL
                GROUP BY account_id
            ) e ON e.account_id = a.id
            WHERE a.user_id = :uid
            ORDER BY a.type, a.name
        """),
        {"uid": str(current_user["id"])},
    ).mappings().all()
    return [_serialize_with_balance(row) for row in rows]


@router.put("/{account_id}", response_model=AccountOut)
def update_account(
    account_id: UUID,
    payload: AccountCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    # Permitir editar balance_inicial (ajuste manual). NÃO permitir editar saldo_atual (é derivado).
    row = db.execute(
        text("""
            UPDATE accounts
            SET name = :name,
                type = :type,
                balance_inicial = :balance_inicial,
                currency = :currency,
                is_asset = :is_asset,
                updated_at = NOW()
            WHERE id = :id AND user_id = :uid
            RETURNING id, name, type, balance_inicial, currency, is_asset, updated_at
        """),
        {
            "id": str(account_id),
            "uid": str(current_user["id"]),
            "name": payload.name,
            "type": payload.type,
            "balance_inicial": float(payload.balance_inicial),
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


@router.get("/summary", response_model=AccountSummary)
def get_accounts_summary(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """Retorna total de ativos, passivos e património líquido com saldo derivado."""
    rows = db.execute(
        text("""
            SELECT
                a.id, a.name, a.type, a.balance_inicial, a.is_asset,
                COALESCE(i.total_rendimentos, 0) AS total_rendimentos,
                COALESCE(e.total_despesas, 0) AS total_despesas
            FROM accounts a
            LEFT JOIN (
                SELECT account_id, SUM(amount) AS total_rendimentos
                FROM incomes
                WHERE user_id = :uid AND account_id IS NOT NULL
                GROUP BY account_id
            ) i ON i.account_id = a.id
            LEFT JOIN (
                SELECT account_id, SUM(amount) AS total_despesas
                FROM expenses
                WHERE user_id = :uid AND account_id IS NOT NULL
                GROUP BY account_id
            ) e ON e.account_id = a.id
            WHERE a.user_id = :uid
            ORDER BY a.type, a.name
        """),
        {"uid": str(current_user["id"])},
    ).mappings().all()

    contas = []
    total_ativos = Decimal("0")
    total_passivos = Decimal("0")

    for row in rows:
        balance_inicial = Decimal(str(row.balance_inicial))
        total_rendimentos = Decimal(str(row.total_rendimentos))
        total_despesas = Decimal(str(row.total_despesas))
        saldo_atual = balance_inicial + total_rendimentos - total_despesas
        is_asset = row.is_asset

        contas.append({
            "id": row.id,
            "name": row.name,
            "type": row.type,
            "balance_inicial": balance_inicial,
            "total_rendimentos": total_rendimentos,
            "total_despesas": total_despesas,
            "saldo_atual": saldo_atual,
            "is_asset": is_asset,
        })

        if is_asset:
            total_ativos += saldo_atual
        else:
            total_passivos += saldo_atual

    patrimonio_liquido = total_ativos - total_passivos

    return {
        "contas": contas,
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

    rows = db.execute(
        text("""
            SELECT
                a.id, a.is_asset, a.balance_inicial,
                COALESCE(i.total_rendimentos, 0) AS total_rendimentos,
                COALESCE(e.total_despesas, 0) AS total_despesas
            FROM accounts a
            LEFT JOIN (
                SELECT account_id, SUM(amount) AS total_rendimentos
                FROM incomes
                WHERE user_id = :uid AND account_id IS NOT NULL
                GROUP BY account_id
            ) i ON i.account_id = a.id
            LEFT JOIN (
                SELECT account_id, SUM(amount) AS total_despesas
                FROM expenses
                WHERE user_id = :uid AND account_id IS NOT NULL
                GROUP BY account_id
            ) e ON e.account_id = a.id
            WHERE a.user_id = :uid
        """),
        {"uid": str(current_user["id"])},
    ).mappings().all()

    total_assets = Decimal("0")
    total_liabilities = Decimal("0")

    for row in rows:
        balance_inicial = Decimal(str(row.balance_inicial))
        total_rendimentos = Decimal(str(row.total_rendimentos))
        total_despesas = Decimal(str(row.total_despesas))
        saldo_atual = balance_inicial + total_rendimentos - total_despesas

        if row.is_asset:
            total_assets += saldo_atual
        else:
            total_liabilities += saldo_atual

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
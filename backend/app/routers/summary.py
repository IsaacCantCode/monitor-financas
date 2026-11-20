from decimal import Decimal
from datetime import date, timedelta
from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List

from app.ai import generate_suggestions
from app.db import get_db
from app.deps import get_current_user
from app.schemas import ResumoFinanceiro, SummaryOut

router = APIRouter()

PERIOD_MAP = {
    "semanal": ("7 days", 1 / 4.33),       # ~0.23 meses
    "mensal": ("30 days", 1),
    "bimestral": ("60 days", 2),
    "trimestral": ("90 days", 3),
    "semestral": ("180 days", 6),
    "anual": ("365 days", 12),
    "todo": (None, None),
}


def _get_expenses_totals(db: Session, interval: str | None, user_id: UUID) -> dict[str, float]:
    where_clause = "WHERE user_id = :uid"
    params = {"uid": str(user_id)}
    if interval:
        where_clause += f" AND expense_date >= CURRENT_DATE - INTERVAL '{interval}'"

    rows = db.execute(
        text(f"""
            SELECT category, SUM(amount) AS total
            FROM expenses
            {where_clause}
            GROUP BY category
        """),
        params
    ).mappings().all()
    return {row["category"]: float(row["total"]) for row in rows}


def _get_income_totals(db: Session, interval: str | None, months: float | None, user_id: UUID) -> tuple[Decimal, dict[str, Decimal]]:
    """Calcula rendimento total no período.

    Para frequency:
    - 'pontual': conta apenas se income_date está no período
    - 'mensal': multiplica pelo número de meses do período
    - 'anual': divide por 12 e multiplica pelos meses do período
    """
    where_clause = "WHERE user_id = :uid"
    params = {"uid": str(user_id)}
    if interval:
        where_clause += f" AND income_date >= CURRENT_DATE - INTERVAL '{interval}'"

    rows = db.execute(
        text(f"""
            SELECT category, frequency, SUM(amount) AS total
            FROM incomes
            {where_clause}
            GROUP BY category, frequency
        """),
        params
    ).mappings().all()

    total = Decimal("0")
    por_fonte: dict[str, Decimal] = {}

    for row in rows:
        amount = Decimal(str(row["total"]))
        freq = row["frequency"]
        cat = row["category"]

        if freq == "pontual":
            calculado = amount
        elif freq == "mensal":
            calculado = amount * (Decimal(str(months)) if months else Decimal("1"))
        elif freq == "anual":
            calculado = amount * (Decimal(str(months)) / Decimal("12")) if months else amount
        else:
            calculado = amount

        total += calculado
        por_fonte[cat] = por_fonte.get(cat, Decimal("0")) + calculado

    return total, por_fonte


def _get_accounts_summary(db: Session, user_id: UUID) -> tuple[Decimal, Decimal, Decimal]:
    row = db.execute(
        text("""
            SELECT
                SUM(CASE WHEN is_asset THEN balance_inicial ELSE 0 END) AS total_ativos,
                SUM(CASE WHEN NOT is_asset THEN balance_inicial ELSE 0 END) AS total_passivos
            FROM accounts
            WHERE user_id = :uid
        """),
        {"uid": str(user_id)}
    ).mappings().one()

    total_ativos = Decimal(str(row.total_ativos or 0))
    total_passivos = Decimal(str(row.total_passivos or 0))
    patrimonio_liquido = total_ativos - total_passivos

    return total_ativos, total_passivos, patrimonio_liquido


@router.get("/resumo", response_model=SummaryOut)
def get_summary(
    periodo: str = Query(default="mensal", description="Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> SummaryOut:
    interval = PERIOD_MAP.get(periodo.lower(), ("30 days", 1))[0]
    totais = _get_expenses_totals(db, interval, current_user["id"])
    return SummaryOut(totais_por_categoria=totais, sugestoes=generate_suggestions(totais))


@router.get("/resumo-financeiro", response_model=ResumoFinanceiro)
def get_resumo_financeiro(
    periodo: str = Query(default="mensal", description="Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> ResumoFinanceiro:
    interval, months = PERIOD_MAP.get(periodo.lower(), ("30 days", 1))

    # 1. Despesas
    por_categoria_despesa = _get_expenses_totals(db, interval, current_user["id"])
    total_despesas = Decimal(str(sum(por_categoria_despesa.values())))

    # 2. Rendimentos
    total_rendimento, por_fonte_rendimento = _get_income_totals(db, interval, months, current_user["id"])

    # 3. Poupança
    poupanca = total_rendimento - total_despesas
    taxa_poupanca = float((poupanca / total_rendimento * Decimal("100"))) if total_rendimento > 0 else 0.0

    # 4. Património
    total_ativos, total_passivos, patrimonio_liquido = _get_accounts_summary(db, current_user["id"])

    # Converter dicts para Decimal
    por_categoria_decimal = {k: Decimal(str(v)) for k, v in por_categoria_despesa.items()}
    por_fonte_decimal = {k: Decimal(str(v)) for k, v in por_fonte_rendimento.items()}

    # Gerar sugestões com contexto financeiro
    sugestoes = generate_suggestions(
        summary=por_categoria_despesa,
        periodo=periodo,
        resumo_financeiro={
            "taxa_poupanca": taxa_poupanca,
            "total_rendimento": float(total_rendimento),
            "total_despesas": float(total_despesas),
            "poupanca": float(poupanca),
            "patrimonio_liquido": float(patrimonio_liquido),
            "total_ativos": float(total_ativos),
            "total_passivos": float(total_passivos),
        }
    )

    return ResumoFinanceiro(
        periodo=periodo,
        total_rendimento=total_rendimento,
        total_despesas=total_despesas,
        poupanca=poupanca,
        taxa_poupanca=taxa_poupanca,
        por_categoria_despesa=por_categoria_decimal,
        por_fonte_rendimento=por_fonte_decimal,
        patrimonio_liquido=patrimonio_liquido,
        total_ativos=total_ativos,
        total_passivos=total_passivos,
    )


# --- Historical Data for Charts ---
class HistoricalMonth(BaseModel):
    mes: str  # Format: "YYYY-MM"
    rendimento: float
    despesas: float
    poupanca: float


class ResumoHistorico(BaseModel):
    meses: List[HistoricalMonth]


@router.get("/resumo-historico", response_model=ResumoHistorico)
def get_resumo_historico(
    meses: int = Query(default=6, ge=1, le=12, description="Número de meses de histórico (1-12)"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> ResumoHistorico:
    """Retorna agregados mensais dos últimos N meses para gráficos de evolução."""
    today = date.today()
    results = []

    for i in range(meses - 1, -1, -1):
        # Calculate first day of the month i months ago
        target_year = today.year
        target_month = today.month - i
        while target_month <= 0:
            target_month += 12
            target_year -= 1

        month_start = date(target_year, target_month, 1)
        if target_month == 12:
            month_end = date(target_year + 1, 1, 1)
        else:
            month_end = date(target_year, target_month + 1, 1)

        # Despesas do mês
        expense_rows = db.execute(
            text("""
                SELECT COALESCE(SUM(amount), 0) AS total
                FROM expenses
                WHERE user_id = :uid AND expense_date >= :start AND expense_date < :end
            """),
            {"uid": str(current_user["id"]), "start": month_start, "end": month_end},
        ).mappings().one()
        total_despesas = float(expense_rows["total"])

        # Rendimentos do mês (considerando frequência)
        income_rows = db.execute(
            text("""
                SELECT category, frequency, SUM(amount) AS total
                FROM incomes
                WHERE user_id = :uid AND income_date < :end
                GROUP BY category, frequency
            """),
            {"uid": str(current_user["id"]), "end": month_end},
        ).mappings().all()

        total_rendimento = Decimal("0")
        for row in income_rows:
            amount = Decimal(str(row["total"]))
            freq = row["frequency"]
            cat = row["category"]

            # Calculate how many months this income applies to in this specific month
            # For monthly frequency: count 1 if the income started before or during this month
            # For annual frequency: count 1/12
            # For pontual: only if income_date falls in this month
            income_date = row.get("income_date")  # Not in SELECT, need to check differently

            if freq == "pontual":
                # Need to check individual records for pontual
                pontual_rows = db.execute(
                    text("""
                        SELECT SUM(amount) AS total
                        FROM incomes
                        WHERE user_id = :uid AND category = :cat AND frequency = 'pontual'
                        AND income_date >= :start AND income_date < :end
                    """),
                    {"uid": str(current_user["id"]), "cat": cat, "start": month_start, "end": month_end},
                ).mappings().one()
                total_rendimento += Decimal(str(pontual_rows["total"] or 0))
            elif freq == "mensal":
                # Check if income started before or during this month
                start_check = db.execute(
                    text("""
                        SELECT 1 FROM incomes
                        WHERE user_id = :uid AND category = :cat AND frequency = 'mensal'
                        AND income_date < :end
                        LIMIT 1
                    """),
                    {"uid": str(current_user["id"]), "cat": cat, "end": month_end},
                ).first()
                if start_check:
                    total_rendimento += amount
            elif freq == "anual":
                start_check = db.execute(
                    text("""
                        SELECT 1 FROM incomes
                        WHERE user_id = :uid AND category = :cat AND frequency = 'anual'
                        AND income_date < :end
                        LIMIT 1
                    """),
                    {"uid": str(current_user["id"]), "cat": cat, "end": month_end},
                ).first()
                if start_check:
                    total_rendimento += amount / Decimal("12")

        total_rendimento_float = float(total_rendimento)
        poupanca = total_rendimento_float - total_despesas

        results.append(HistoricalMonth(
            mes=month_start.strftime("%Y-%m"),
            rendimento=total_rendimento_float,
            despesas=total_despesas,
            poupanca=poupanca,
        ))

    return ResumoHistorico(meses=results)
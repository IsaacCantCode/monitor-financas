from decimal import Decimal
from datetime import date, timedelta
from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List

from app.ai import generate_suggestions, generate_insights
from app.db import get_db
from app.deps import get_current_user
from app.schemas import ResumoFinanceiro, SummaryOut, ComparacaoOut, PeriodoComparacao, VariacaoCategoria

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


def _fallback_insights(resumo: dict, periodo: str) -> list[str]:
    """
    Regras determinísticas quando a IA falha.
    Insights baseados no período e nas categorias.
    """
    insights = []
    total = resumo.get("total", 0)
    por_categoria = resumo.get("por_categoria", {})
    total_rendimento = resumo.get("total_rendimento", 0)

    if total == 0:
        return [f"Ainda não registaste despesas neste período ({periodo}). "
                f"Adiciona a primeira despesa para começar."]

    # 1. Categoria dominante
    if por_categoria:
        cat_maior, valor_maior = max(por_categoria.items(), key=lambda x: x[1])
        pct = (valor_maior / total) * 100
        if pct > 50:
            insights.append(
                f"⚠️ {cat_maior} representa {pct:.0f}% das tuas despesas "
                f"({valor_maior:.2f}€). Considera reduzir."
            )
        elif pct > 30:
            insights.append(
                f"{cat_maior} ocupa {pct:.0f}% do teu orçamento "
                f"({valor_maior:.2f}€). Está dentro do esperado."
            )

    # 2. Insights específicos do período
    if periodo == "semanal":
        if total > 200:
            insights.append(
                f"Gastaste {total:.2f}€ esta semana. Tenta manter abaixo "
                f"de 150€ nas próximas semanas."
            )
    elif periodo == "mensal":
        if total > 800:
            insights.append(
                f"Gastaste {total:.2f}€ este mês. Se continuares assim, "
                f"vais gastar ~{total*12:.0f}€ por ano."
            )
        elif total < 300:
            insights.append(
                f"Boa! Gastaste apenas {total:.2f}€ este mês. "
                f"Continua assim."
            )
    elif periodo == "anual":
        insights.append(
            f"Total anual: {total:.2f}€. Média mensal: {total/12:.2f}€."
        )

    # 3. Alerta se poupança for negativa (se houver income no resumo)
    if total_rendimento > 0:
        poupanca = total_rendimento - total
        if poupanca < 0:
            insights.append(
                f"⚠️ Estás a gastar mais do que recebes neste período. "
                f"Poupança: {poupanca:.2f}€."
            )
        elif poupanca / total_rendimento < 0.2:
            insights.append(
                f"Taxa de poupança baixa ({(poupanca/total_rendimento)*100:.0f}%). "
                f"Tenta poupar pelo menos 20%."
            )

    # 4. Fallback se não houver insights
    if not insights:
        insights.append(
            f"Registaste {len(por_categoria)} categorias de despesas "
            f"neste período. Total: {total:.2f}€."
        )

    return insights


def _calcular_resumo_para_insights(db: Session, user_id: UUID, periodo: str) -> dict:
    """Calcula resumo do período para gerar insights (reutiliza lógica do /resumo)."""
    interval, months = PERIOD_MAP.get(periodo.lower(), ("30 days", 1))

    # Despesas
    por_categoria = _get_expenses_totals(db, interval, user_id)
    total_despesas = sum(por_categoria.values())

    # Rendimentos
    total_rendimento, _ = _get_income_totals(db, interval, months, user_id)
    total_rendimento_float = float(total_rendimento)

    return {
        "periodo": periodo,
        "total": total_despesas,
        "por_categoria": por_categoria,
        "total_rendimento": total_rendimento_float,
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


# =============================================================================
# FASE 10: Insights Dinâmicos por Período
# =============================================================================

class InsightsResponse(BaseModel):
    periodo: str
    insights: list[str]


@router.get("/insights", response_model=InsightsResponse)
def get_insights(
    periodo: str = Query(default="mensal", description="Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> InsightsResponse:
    """Devolve insights personalizados para o período selecionado."""
    resumo = _calcular_resumo_para_insights(db, current_user["id"], periodo)

    try:
        insights = generate_insights(resumo, periodo)
    except Exception:
        insights = _fallback_insights(resumo, periodo)

    return InsightsResponse(periodo=periodo, insights=insights)


# =============================================================================
# FASE 11: Comparação de Períodos
# =============================================================================

def _calcular_periodo_anterior(periodo: str) -> tuple[date, date, date, date]:
    """
    Devolve (inicio_atual, fim_atual, inicio_anterior, fim_anterior)
    para o período pedido.
    """
    hoje = date.today()

    if periodo == "semanal":
        inicio_atual = hoje - timedelta(days=7)
        fim_atual = hoje
        inicio_anterior = inicio_atual - timedelta(days=7)
        fim_anterior = inicio_atual
    elif periodo == "mensal":
        inicio_atual = hoje - timedelta(days=30)
        fim_atual = hoje
        inicio_anterior = inicio_atual - timedelta(days=30)
        fim_anterior = inicio_atual
    elif periodo == "bimestral":
        inicio_atual = hoje - timedelta(days=60)
        fim_atual = hoje
        inicio_anterior = inicio_atual - timedelta(days=60)
        fim_anterior = inicio_atual
    elif periodo == "trimestral":
        inicio_atual = hoje - timedelta(days=90)
        fim_atual = hoje
        inicio_anterior = inicio_atual - timedelta(days=90)
        fim_anterior = inicio_atual
    elif periodo == "semestral":
        inicio_atual = hoje - timedelta(days=180)
        fim_atual = hoje
        inicio_anterior = inicio_atual - timedelta(days=180)
        fim_anterior = inicio_atual
    elif periodo == "anual":
        inicio_atual = hoje - timedelta(days=365)
        fim_atual = hoje
        inicio_anterior = inicio_atual - timedelta(days=365)
        fim_anterior = inicio_atual
    else:  # "todo" — compara com "nada" (início dos tempos)
        inicio_atual = date(2000, 1, 1)
        fim_atual = hoje
        inicio_anterior = date(2000, 1, 1)
        fim_anterior = inicio_atual

    return inicio_atual, fim_atual, inicio_anterior, fim_anterior


def _por_categoria_periodo(db: Session, uid: str, inicio: date, fim: date) -> dict[str, float]:
    """Obtém totais por categoria para um intervalo de datas."""
    rows = db.execute(
        text("""
            SELECT category, SUM(amount) AS total
            FROM expenses
            WHERE user_id = :uid AND expense_date BETWEEN :i AND :f
            GROUP BY category
        """),
        {"uid": uid, "i": inicio, "f": fim}
    ).mappings().all()
    return {r["category"]: float(r["total"]) for r in rows}


@router.get("/comparacao", response_model=ComparacaoOut)
def get_comparacao(
    periodo: str = Query(default="mensal", description="Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> ComparacaoOut:
    """
    Compara despesas do período atual com o período anterior equivalente.
    Devolve totais e variações por categoria.
    """
    ia, fa, ip, fp = _calcular_periodo_anterior(periodo)
    uid = current_user["id"]

    # Query total atual
    total_atual = db.execute(
        text("""
            SELECT COALESCE(SUM(amount), 0) AS total
            FROM expenses
            WHERE user_id = :uid AND expense_date BETWEEN :i AND :f
        """),
        {"uid": uid, "i": ia, "f": fa}
    ).scalar() or 0

    # Query total anterior
    total_anterior = db.execute(
        text("""
            SELECT COALESCE(SUM(amount), 0) AS total
            FROM expenses
            WHERE user_id = :uid AND expense_date BETWEEN :i AND :f
        """),
        {"uid": uid, "i": ip, "f": fp}
    ).scalar() or 0

    # Por categoria (atual e anterior)
    cat_atual = _por_categoria_periodo(db, str(uid), ia, fa)
    cat_anterior = _por_categoria_periodo(db, str(uid), ip, fp)

    # Categorias união
    todas_cats = set(cat_atual.keys()) | set(cat_anterior.keys())

    variacoes = {}
    for cat in todas_cats:
        a = cat_atual.get(cat, 0)
        b = cat_anterior.get(cat, 0)
        delta = a - b
        pct = ((a - b) / b * 100) if b > 0 else (100.0 if a > 0 else 0.0)
        variacoes[cat] = {
            "atual": round(a, 2),
            "anterior": round(b, 2),
            "delta_abs": round(delta, 2),
            "delta_pct": round(pct, 1),
        }

    # Total delta
    delta_total = total_atual - total_anterior
    pct_total = ((total_atual - total_anterior) / total_anterior * 100) if total_anterior > 0 else (100.0 if total_atual > 0 else 0.0)

    return ComparacaoOut(
        periodo=periodo,
        periodo_atual=PeriodoComparacao(inicio=str(ia), fim=str(fa), total=round(float(total_atual), 2)),
        periodo_anterior=PeriodoComparacao(inicio=str(ip), fim=str(fp), total=round(float(total_anterior), 2)),
        delta_total=round(float(delta_total), 2),
        delta_total_pct=round(float(pct_total), 1),
        por_categoria=variacoes,
    )


# =============================================================================
# FASE 12: Previsão de Despesas (US-20)
# =============================================================================

class ForecastMonth(BaseModel):
    mes: str
    previsto: float
    real: float | None = None


class PrevisaoResponse(BaseModel):
    """Previsão baseada em média móvel de 3 meses."""
    categoria: str
    media_movel_3m: float
    previsao_proximo_mes: float
    historico: list[ForecastMonth]
    total_previsao: float


@router.get("/previsao", response_model=list[PrevisaoResponse])
def get_previsao(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[PrevisaoResponse]:
    """
    Devolve previsão de despesas para o próximo mês baseada em média móvel de 3 meses.
    Para cada categoria com histórico suficiente, calcula a média dos últimos 3 meses completos.
    Exclui o mês atual (que pode estar incompleto).
    """
    today = date.today()
    uid = str(current_user["id"])

    # Mês atual (para excluir)
    current_month_str = today.strftime("%Y-%m")

    # Obter últimos 4 meses: 3 meses completos anteriores + mês atual
    # Loop de 3 a 0 (inclusive) para obter 4 meses incluindo o atual
    results = []

    for i in range(3, -1, -1):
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

        month_str = month_start.strftime("%Y-%m")
        is_current_month = (month_str == current_month_str)

        rows = db.execute(
            text("""
                SELECT category, SUM(amount) AS total
                FROM expenses
                WHERE user_id = :uid AND expense_date >= :start AND expense_date < :end
                GROUP BY category
            """),
            {"uid": uid, "start": month_start, "end": month_end},
        ).mappings().all()

        for row in rows:
            results.append({
                "mes": month_str,
                "categoria": row["category"],
                "total": float(row["total"]),
                "is_current_month": is_current_month,
            })

    # Agrupar por categoria
    from collections import defaultdict
    cat_data = defaultdict(list)
    for r in results:
        cat_data[r["categoria"]].append({
            "mes": r["mes"],
            "total": r["total"],
            "is_current_month": r["is_current_month"],
        })

    previsoes = []

    for categoria, meses in cat_data.items():
        # Ordenar por mês
        meses_ordenados = sorted(meses, key=lambda x: x["mes"])

        # Separar meses completos (não atual) do mês atual
        meses_completos = [m for m in meses_ordenados if not m["is_current_month"]]

        # Precisamos de pelo menos 3 meses completos para calcular média móvel
        if len(meses_completos) >= 3:
            # Pegar últimos 3 meses completos
            ultimos_3 = meses_completos[-3:]
            media_movel = sum(m["total"] for m in ultimos_3) / 3
            previsao = media_movel
        elif len(meses_completos) > 0:
            # Se temos menos de 3 meses completos, usar média simples dos completos
            media_movel = sum(m["total"] for m in meses_completos) / len(meses_completos)
            previsao = media_movel
        else:
            continue

        # Preparar histórico para resposta (inclui todos os meses, até o atual)
        historico = [
            ForecastMonth(mes=m["mes"], previsto=0, real=m["total"])
            for m in meses_ordenados
        ]

        previsoes.append(PrevisaoResponse(
            categoria=categoria,
            media_movel_3m=round(media_movel, 2),
            previsao_proximo_mes=round(previsao, 2),
            historico=historico,
            total_previsao=round(previsao, 2),
        ))

    # Ordenar por previsão decrescente
    previsoes.sort(key=lambda x: x.previsao_proximo_mes, reverse=True)

    return previsoes
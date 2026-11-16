from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai import generate_suggestions
from app.db import get_db
from app.schemas import SummaryOut

router = APIRouter()


@router.get("/resumo", response_model=SummaryOut)
def get_summary(db: Session = Depends(get_db)) -> SummaryOut:
    rows = db.execute(
        text("""
            SELECT category, SUM(amount) AS total
            FROM expenses
            WHERE expense_date >= CURRENT_DATE - INTERVAL '30 days'
            GROUP BY category
        """)
    ).mappings().all()

    totais = {row["category"]: float(row["total"]) for row in rows}
    return SummaryOut(totais_por_categoria=totais, sugestoes=generate_suggestions(totais))

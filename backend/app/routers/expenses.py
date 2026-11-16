from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai import AIExtractionError, extract_from_image, extract_from_text
from app.config import settings
from app.db import get_db
from app.schemas import ExpenseExtract, ExpenseOut, TextExpenseIn

router = APIRouter()

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = settings.max_upload_mb * 1024 * 1024


def _save(db: Session, extracted: ExpenseExtract, source: str, raw_input: str | None) -> dict[str, Any]:
    """Grava a despesa já validada. Só dados estruturados chegam aqui, nunca a imagem."""
    row = db.execute(
        text("""
            INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input)
            VALUES (:merchant, :amount, :currency, :expense_date, :category, :source, :raw_input)
            RETURNING id, merchant, amount, currency, expense_date, category, source, created_at
        """),
        {
            "merchant": extracted.merchant,
            "amount": extracted.amount,
            "currency": extracted.currency,
            "expense_date": extracted.expense_date,
            "category": extracted.category,
            "source": source,
            "raw_input": raw_input,
        },
    ).mappings().one()
    db.commit()
    return dict(row)


@router.post("/foto", status_code=201, response_model=ExpenseOut)
def create_from_photo(file: UploadFile = File(...), db: Session = Depends(get_db)) -> dict[str, Any]:
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Formato não suportado. Usa JPG, PNG ou WEBP.")

    # Lê no máximo MAX_BYTES + 1 para detetar ficheiros grandes sem carregar tudo em memória
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"Ficheiro demasiado grande. Máximo {settings.max_upload_mb} MB.")

    try:
        extracted = extract_from_image(data, file.content_type)
    except AIExtractionError:
        raise HTTPException(422, "Não foi possível extrair dados válidos desta imagem.")

    return _save(db, extracted, source="foto", raw_input=None)


@router.post("/texto", status_code=201, response_model=ExpenseOut)
def create_from_text(payload: TextExpenseIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        extracted = extract_from_text(payload.texto)
    except AIExtractionError:
        raise HTTPException(422, "Não foi possível perceber esta despesa. Tenta escrever de forma mais clara.")

    return _save(db, extracted, source="texto", raw_input=payload.texto)


@router.get("", response_model=list[ExpenseOut])
def list_expenses(
    limite: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.execute(
        text("""
            SELECT id, merchant, amount, currency, expense_date, category, source, created_at
            FROM expenses
            ORDER BY expense_date DESC, created_at DESC
            LIMIT :limite
        """),
        {"limite": limite},
    ).mappings().all()
    return [dict(row) for row in rows]

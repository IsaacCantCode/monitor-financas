from datetime import date
from typing import Any
import csv
import io
import re
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai import AIExtractionError, extract_from_image, extract_from_text, extract_from_bank_statement_image
from app.config import settings
from app.db import get_db
from app.deps import get_current_user
from app.schemas import (
    DuplicateCheckOut,
    ExpenseConfirmIn,
    ExpenseExtract,
    ExpenseOut,
    ExpensePreviewOut,
    ExpenseUpdate,
    TextExpenseIn,
)
from uuid import UUID
from fastapi.responses import StreamingResponse

router = APIRouter()

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = settings.max_upload_mb * 1024 * 1024

# Períodos (mesmo mapa do summary router)
PERIOD_MAP = {
    "semanal": "7 days",
    "mensal": "30 days",
    "bimestral": "60 days",
    "trimestral": "90 days",
    "semestral": "180 days",
    "anual": "365 days",
    "todo": None,
}


def _get_period_interval(periodo: str | None) -> str | None:
    """Converte string de período em intervalo SQL ou None para 'todo'."""
    if not periodo:
        return None
    return PERIOD_MAP.get(periodo.lower())


def _save(db: Session, extracted: ExpenseExtract, source: str, raw_input: str | None, user_id: UUID, account_id: UUID | None = None, notes: str | None = None) -> dict[str, Any]:
    """Grava a despesa já validada. Só dados estruturados chegam aqui, nunca a imagem."""
    row = db.execute(
        text("""
            INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id, account_id, notes)
            VALUES (:merchant, :amount, :currency, :expense_date, :category, :source, :raw_input, :user_id, :account_id, :notes)
            RETURNING id, merchant, amount, currency, expense_date, category, source, raw_input, account_id, notes, created_at
        """),
        {
            "merchant": extracted.merchant,
            "amount": extracted.amount,
            "currency": extracted.currency,
            "expense_date": extracted.expense_date,
            "category": extracted.category,
            "source": source,
            "raw_input": raw_input,
            "user_id": str(user_id),
            "account_id": str(account_id) if account_id else None,
            "notes": notes,
        },
    ).mappings().one()
    db.commit()
    return dict(row)


def _find_duplicates(
    db: Session,
    user_id: UUID,
    merchant: str,
    amount: Decimal,
    expense_date: date,
) -> list[dict[str, Any]]:
    """
    Procura despesas semelhantes do utilizador.
    Critérios:
    - merchant: match parcial case-insensitive (qualquer direção)
    - amount: dentro de ±5%
    - expense_date: dentro de ±3 dias
    Devolve até 5 resultados, ordenados por proximidade de data.
    """
    amount_lo = amount * Decimal("0.95")
    amount_hi = amount * Decimal("1.05")

    # Calcular datas ±3 dias no Python
    from datetime import timedelta
    date_lo = expense_date - timedelta(days=3)
    date_hi = expense_date + timedelta(days=3)

    # Construir padrões ILIKE em Python
    merchant_pattern = f"%{merchant}%"

    rows = db.execute(
        text("""
            SELECT id, merchant, amount, currency, expense_date, category, source, raw_input, account_id, notes, created_at
            FROM expenses
            WHERE user_id = :uid
              AND merchant ILIKE :merchant_pattern
              AND amount BETWEEN :amount_lo AND :amount_hi
              AND expense_date BETWEEN :date_lo AND :date_hi
            ORDER BY ABS(expense_date - :date) ASC
            LIMIT 5
        """),
        {
            "uid": str(user_id),
            "merchant_pattern": merchant_pattern,
            "amount_lo": amount_lo,
            "amount_hi": amount_hi,
            "date_lo": date_lo,
            "date_hi": date_hi,
            "date": expense_date,
        },
    ).mappings().all()
    return [dict(row) for row in rows]


def _build_preview(
    extracted: ExpenseExtract,
    source: str,
    raw_input: str | None,
    duplicates: list[dict[str, Any]],
) -> dict[str, Any]:
    """Constrói o objeto ExpensePreviewOut a partir dos dados extraídos e duplicados."""
    warning = None
    if duplicates:
        warning = f"⚠️ Encontrámos {len(duplicates)} despesa(s) semelhante(s). Confirma que não é duplicado."
    return {
        "merchant": extracted.merchant,
        "amount": extracted.amount,
        "currency": extracted.currency,
        "expense_date": extracted.expense_date,
        "category": extracted.category,
        "source": source,
        "raw_input": raw_input,
        "duplicates": duplicates,
        "warning": warning,
    }


@router.post("/foto", status_code=201, response_model=ExpenseOut, deprecated=True)
def create_from_photo(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    DEPRECATED: usar /api/expenses/preview/foto + /api/expenses/confirm.
    Mantido para compatibilidade. Será removido em versão futura.
    """
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Formato não suportado. Usa JPG, PNG ou WEBP.")

    # Lê no máximo MAX_BYTES + 1 para detetar ficheiros grandes sem carregar tudo em memória
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"Ficheiro demasiado grande. Máximo {settings.max_upload_mb} MB.")

    try:
        extracted = extract_from_image(data, file.content_type)
    except AIExtractionError as exc:
        raise HTTPException(422, str(exc))

    return _save(db, extracted, source="foto", raw_input=None, user_id=current_user["id"])


@router.post("/texto", status_code=201, response_model=ExpenseOut, deprecated=True)
def create_from_text(
    payload: TextExpenseIn,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    DEPRECATED: usar /api/expenses/preview/texto + /api/expenses/confirm.
    Mantido para compatibilidade. Será removido em versão futura.
    """
    try:
        extracted = extract_from_text(payload.texto)
    except AIExtractionError as exc:
        raise HTTPException(422, str(exc))

    # Validar account_id se fornecido - confirmar que a conta pertence ao user
    if payload.account_id is not None:
        account_exists = db.execute(
            text("SELECT 1 FROM accounts WHERE id = :account_id AND user_id = :uid"),
            {"account_id": str(payload.account_id), "uid": current_user["id"]},
        ).first()
        if not account_exists:
            raise HTTPException(400, "Conta inválida")

    return _save(
        db,
        extracted,
        source="texto",
        raw_input=payload.texto,
        user_id=current_user["id"],
        account_id=payload.account_id,
        notes=payload.notes,
    )


# =============================================================================
# FASE 4 — PREVIEW / CONFIRM / DUPLICADOS
# =============================================================================

@router.post("/preview/texto", response_model=ExpensePreviewOut)
def preview_from_text(
    payload: TextExpenseIn,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Preview de despesa por texto: extrai dados via IA, verifica duplicados,
    NÃO grava na BD. O utilizador revê e confirma via POST /confirm.
    """
    if not payload.texto or not payload.texto.strip():
        raise HTTPException(400, "Texto não pode ser vazio")
    if len(payload.texto) > 500:
        raise HTTPException(400, "Texto demasiado longo (máx. 500 caracteres)")

    try:
        extracted = extract_from_text(payload.texto)
    except AIExtractionError as exc:
        raise HTTPException(422, str(exc))

    # Validar account_id se fornecido
    if payload.account_id is not None:
        account_exists = db.execute(
            text("SELECT 1 FROM accounts WHERE id = :account_id AND user_id = :uid"),
            {"account_id": str(payload.account_id), "uid": current_user["id"]},
        ).first()
        if not account_exists:
            raise HTTPException(400, "Conta inválida")

    # Verificar duplicados
    duplicates = _find_duplicates(
        db,
        current_user["id"],
        extracted.merchant,
        extracted.amount,
        extracted.expense_date,
    )

    return _build_preview(extracted, source="texto", raw_input=payload.texto, duplicates=duplicates)


@router.post("/preview/foto", response_model=ExpensePreviewOut)
def preview_from_photo(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Preview de despesa por foto: extrai dados via IA, verifica duplicados,
    NÃO grava na BD. O utilizador revê e confirma via POST /confirm.
    """
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Formato não suportado. Usa JPG, PNG ou WEBP.")

    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"Ficheiro demasiado grande. Máximo {settings.max_upload_mb} MB.")

    try:
        extracted = extract_from_image(data, file.content_type)
    except AIExtractionError as exc:
        raise HTTPException(422, str(exc))

    # Verificar duplicados
    duplicates = _find_duplicates(
        db,
        current_user["id"],
        extracted.merchant,
        extracted.amount,
        extracted.expense_date,
    )

    return _build_preview(extracted, source="foto", raw_input=None, duplicates=duplicates)


@router.get("/check-duplicate", response_model=DuplicateCheckOut)
def check_duplicate(
    merchant: str = Query(...),
    amount: Decimal = Query(...),
    expense_date: date = Query(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Verifica duplicados para os parâmetros dados.
    Útil para o frontend re-verificar antes do confirm (user pode ter editado campos).
    """
    duplicates = _find_duplicates(
        db,
        current_user["id"],
        merchant,
        amount,
        expense_date,
    )
    return {"duplicates": duplicates, "count": len(duplicates)}


@router.post("/confirm", status_code=201, response_model=ExpenseOut)
def confirm_expense(
    payload: ExpenseConfirmIn,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Confirma e grava a despesa após revisão do utilizador.
    Não bloqueia se houver duplicados (o user já viu o warning no preview).
    """
    # Validar account_id se fornecido
    if payload.account_id is not None:
        account_exists = db.execute(
            text("SELECT 1 FROM accounts WHERE id = :account_id AND user_id = :uid"),
            {"account_id": str(payload.account_id), "uid": current_user["id"]},
        ).first()
        if not account_exists:
            raise HTTPException(400, "Conta inválida")

    # Opcional: verificar duplicados e logar warning (não bloquear)
    duplicates = _find_duplicates(
        db,
        current_user["id"],
        payload.merchant,
        payload.amount,
        payload.expense_date,
    )
    if duplicates:
        import logging
        logging.warning(f"User {current_user['id']} confirmed expense with {len(duplicates)} potential duplicates")

    # Construir ExpenseExtract para reutilizar _save
    extracted = ExpenseExtract(
        merchant=payload.merchant,
        amount=payload.amount,
        currency=payload.currency,
        expense_date=payload.expense_date,
        category=payload.category,
    )

    return _save(
        db,
        extracted,
        source=payload.source,
        raw_input=payload.raw_input,
        user_id=current_user["id"],
        account_id=payload.account_id,
        notes=payload.notes,
    )


@router.get("", response_model=list[ExpenseOut])
def list_expenses(
    limite: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    categoria: str | None = Query(default=None),
    periodo: str | None = Query(default=None),
    search: str | None = Query(default=None),
    source: str | None = Query(default=None),
    account_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    interval = _get_period_interval(periodo)
    where_clauses = ["user_id = :uid"]
    params = {"uid": current_user["id"], "limite": limite, "offset": offset}

    if interval:
        where_clauses.append("expense_date >= CURRENT_DATE - INTERVAL :interval")
        params["interval"] = interval

    if categoria:
        where_clauses.append("category = :categoria")
        params["categoria"] = categoria

    if source:
        where_clauses.append("source = :source")
        params["source"] = source

    if search:
        where_clauses.append("merchant ILIKE :search")
        params["search"] = f"%{search}%"

    if account_id:
        where_clauses.append("account_id = :account_id")
        params["account_id"] = str(account_id)

    where_sql = "WHERE " + " AND ".join(where_clauses)

    rows = db.execute(
        text(f"""
            SELECT id, merchant, amount, currency, expense_date, category, source, raw_input, account_id, notes, created_at
            FROM expenses
            {where_sql}
            ORDER BY expense_date DESC, created_at DESC
            LIMIT :limite OFFSET :offset
        """),
        params,
    ).mappings().all()
    return [dict(row) for row in rows]


# =============================================================================
# EXPORT CSV
# =============================================================================

@router.get("/export")
def export_expenses_csv(
    periodo: str | None = Query(default=None),
    categoria: str | None = Query(default=None),
    search: str | None = Query(default=None),
    source: str | None = Query(default=None),
    account_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """
    Exporta despesas para CSV.
    Usa os mesmos filtros do GET /expenses mas sem limite de registos.
    """
    interval = _get_period_interval(periodo)
    where_clauses = ["user_id = :uid"]
    params = {"uid": current_user["id"]}

    if interval:
        where_clauses.append("expense_date >= CURRENT_DATE - INTERVAL :interval")
        params["interval"] = interval

    if categoria:
        where_clauses.append("category = :categoria")
        params["categoria"] = categoria

    if source:
        where_clauses.append("source = :source")
        params["source"] = source

    if search:
        where_clauses.append("merchant ILIKE :search")
        params["search"] = f"%{search}%"

    if account_id:
        where_clauses.append("account_id = :account_id")
        params["account_id"] = str(account_id)

    where_sql = "WHERE " + " AND ".join(where_clauses)

    rows = db.execute(
        text(f"""
            SELECT id, expense_date, merchant, amount, currency, category, source,
                   COALESCE((SELECT name FROM accounts WHERE id = expenses.account_id), '') as account_name,
                   notes, created_at
            FROM expenses
            {where_sql}
            ORDER BY expense_date DESC, created_at DESC
        """),
        params,
    ).mappings().all()

    # Gerar CSV em memória
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "id", "data", "merchant", "amount", "currency", "category",
        "source", "account", "notes", "created_at"
    ])
    for row in rows:
        writer.writerow([
            row["id"],
            row["expense_date"],
            row["merchant"],
            row["amount"],
            row["currency"],
            row["category"],
            row["source"],
            row["account_name"],
            row["notes"] or "",
            row["created_at"],
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=despesas.csv"
        }
    )


@router.put("/{expense_id}", response_model=ExpenseOut)
def update_expense(
    expense_id: UUID,
    payload: ExpenseUpdate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    # Validar categoria se fornecida
    if payload.category is not None:
        allowed = ("Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros")
        if payload.category not in allowed:
            raise HTTPException(400, "Categoria inválida")

    # Validar account_id se fornecido - confirmar que a conta pertence ao user
    if payload.account_id is not None:
        account_exists = db.execute(
            text("SELECT 1 FROM accounts WHERE id = :account_id AND user_id = :uid"),
            {"account_id": str(payload.account_id), "uid": current_user["id"]},
        ).first()
        if not account_exists:
            raise HTTPException(400, "Conta inválida")

    # Build dynamic update
    set_clauses = []
    params = {"id": str(expense_id), "uid": current_user["id"]}

    if payload.merchant is not None:
        set_clauses.append("merchant = :merchant")
        params["merchant"] = payload.merchant
    if payload.amount is not None:
        set_clauses.append("amount = :amount")
        params["amount"] = str(payload.amount)
    if payload.expense_date is not None:
        set_clauses.append("expense_date = :expense_date")
        params["expense_date"] = payload.expense_date
    if payload.category is not None:
        set_clauses.append("category = :category")
        params["category"] = payload.category
    if payload.account_id is not None:
        set_clauses.append("account_id = :account_id")
        params["account_id"] = str(payload.account_id)
    if payload.notes is not None:
        set_clauses.append("notes = :notes")
        params["notes"] = payload.notes

    if not set_clauses:
        raise HTTPException(400, "Nenhum campo para atualizar")

    set_sql = ", ".join(set_clauses)

    row = db.execute(
        text(f"""
            UPDATE expenses
            SET {set_sql}
            WHERE id = :id AND user_id = :uid
            RETURNING id, merchant, amount, currency, expense_date, category, source, raw_input, account_id, notes, created_at
        """),
        params,
    ).mappings().first()

    if not row:
        raise HTTPException(404, "Despesa não encontrada")

    db.commit()
    return dict(row)


@router.delete("/{expense_id}", status_code=204)
def delete_expense(
    expense_id: UUID,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> None:
    result = db.execute(
        text("DELETE FROM expenses WHERE id = :id AND user_id = :uid"),
        {"id": str(expense_id), "uid": current_user["id"]},
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(404, "Despesa não encontrada")


# --- Extratos bancários ---

BANK_CSV_COLUMNS = {
    # Padrões comuns de bancos portugueses
    "date": ["data", "date", "data movimento", "data valor", "data_contabil"],
    "description": ["descrição", "descricao", "descrição movimento", "memo", "conceito", "detalhe"],
    "amount": ["valor", "amount", "montante", "débito", "debito", "crédito", "credito", "movimento"],
    "balance": ["saldo", "balance", "saldo contabil"],
}


def _detect_csv_dialect(content: str) -> csv.Dialect:
    """Deteta o delimitador do CSV."""
    sniffer = csv.Sniffer()
    try:
        return sniffer.sniff(content[:2048])
    except csv.Error:
        class DefaultDialect(csv.Dialect):
            delimiter = ";"
            quotechar = '"'
            escapechar = None
            doublequote = True
            skipinitialspace = True
            lineterminator = "\r\n"
            quoting = csv.QUOTE_MINIMAL
        return DefaultDialect


def _normalize_column_name(name: str) -> str:
    return re.sub(r"[^\w]+", "", name.lower().strip())


def _find_column(headers: list[str], possible_names: list[str]) -> int | None:
    normalized_headers = [_normalize_column_name(h) for h in headers]
    for target in possible_names:
        target_norm = _normalize_column_name(target)
        for i, h in enumerate(normalized_headers):
            if target_norm in h or h in target_norm:
                return i
    return None


def _parse_amount(value: str) -> Decimal | None:
    """Converte string para Decimal, lidando com formatos portugueses e negativos."""
    if not value:
        return None
    # Detectar sinal negativo
    is_negative = value.strip().startswith("-")
    # Remove espaços, símbolos de moeda, sinal
    cleaned = re.sub(r"[€\$\s\-]", "", value.strip())
    # Formato português: 1.234,56 ou 1234,56
    # Formato internacional: 1,234.56
    if "," in cleaned and "." in cleaned:
        # Tem ambos: assumir que o último é decimal
        if cleaned.rfind(",") > cleaned.rfind("."):
            # Vírgula é decimal: 1.234,56
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            # Ponto é decimal: 1,234.56
            cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        # Só vírgula: pode ser decimal (português) ou milhares (intl)
        parts = cleaned.split(",")
        if len(parts[-1]) == 2 and len(parts) <= 2:
            # Provavelmente decimal: 1234,56
            cleaned = cleaned.replace(",", ".")
        else:
            # Provavelmente milhares: 1,234
            cleaned = cleaned.replace(",", "")
    elif "." in cleaned:
        # Só ponto: pode ser decimal (intl) ou milhares (português)
        parts = cleaned.split(".")
        if len(parts[-1]) == 3 and len(parts) > 1:
            # Provavelmente milhares: 1.234
            cleaned = cleaned.replace(".", "")
        else:
            # Provavelmente decimal: 1234.56
            pass
    try:
        result = Decimal(cleaned)
        if is_negative:
            result = -result
        return result
    except Exception:
        return None


def _parse_date(value: str) -> date | None:
    """Tenta vários formatos de data."""
    formats = [
        "%Y-%m-%d",
        "%d/%m/%Y",
        "%d-%m-%Y",
        "%d.%m.%Y",
        "%Y/%m/%d",
    ]
    for fmt in formats:
        try:
            return date.fromisoformat(value) if fmt == "%Y-%m-%d" else __import__("datetime").datetime.strptime(value, fmt).date()
        except Exception:
            continue
    return None


def _categorize_from_description(desc: str) -> str:
    """Categorização simples baseada em palavras-chave."""
    desc_lower = desc.lower()
    rules = {
        "Alimentação": ["supermercado", "mercado", "continente", "pingo doce", "aldi", "lidl", "minipreço", "intermarché", "restaurante", "café", "padaria", "pastelaria", "mcdonald", "burger king", "kfc", "pizza", "sushi"],
        "Transporte": ["uber", "bolt", "taxi", "cp ", "comboio", "metro", "autocarro", "carros", "galp", "repsol", "bp ", "shell", "combustível", "gasolina", "gasóleo", "portagem", "via verde"],
        "Saúde": ["farmácia", "farmacia", "hospital", "clínica", "clinica", "médico", "medico", "dentista", "fisioterapia", "óptica", "optica", "farmácia"],
        "Lazer": ["cinema", "teatro", "show", "bilheteira", "spotify", "netflix", "youtube", "gaming", "steam", "playstation", "xbox", "livraria", "fnac", "worten"],
        "Compras": ["amazon", "ebay", "aliexpress", "zara", "h&m", "primark", "decathlon", "ikea", "leroy merlin", "aki", "bricomarché", "vestuário", "calçado", "roupa", "sapatos"],
    }
    for category, keywords in rules.items():
        if any(kw in desc_lower for kw in keywords):
            return category
    return "Outros"


@router.post("/extrato", status_code=201)
async def upload_bank_statement(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Upload e parsing de extrato bancário (CSV ou OFX).
    Retorna lista de despesas criadas.
    """
    content = await file.read()

    if len(content) > MAX_BYTES:
        raise HTTPException(413, f"Ficheiro demasiado grande. Máximo {settings.max_upload_mb} MB.")

    filename = file.filename or ""
    ext = filename.lower().split(".")[-1] if "." in filename else ""

    expenses_created = []
    errors = []

    if ext == "csv":
        expenses_created, errors = _parse_csv_statement(content, db, current_user["id"])
    elif ext in ("ofx", "qfx"):
        expenses_created, errors = _parse_ofx_statement(content, db, current_user["id"])
    else:
        raise HTTPException(400, "Formato não suportado. Usa CSV ou OFX/QFX.")

    return {
        "created": len(expenses_created),
        "expenses": expenses_created,
        "errors": errors,
    }


# =============================================================================
# EXTRATO POR IMAGEM (US-06)
# =============================================================================

@router.post("/extrato-imagem", response_model=ExpensePreviewOut)
async def extrato_imagem(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Upload de imagem de extrato bancário: extrai o maior débito via IA (vision),
    verifica duplicados, devolve preview (NÃO grava).
    O utilizador confirma depois via POST /confirm.
    """
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(400, "Formato não suportado. Usa JPG, PNG ou WEBP.")

    content = await file.read()
    if len(content) > MAX_BYTES:
        raise HTTPException(413, f"Ficheiro demasiado grande. Máximo {settings.max_upload_mb} MB.")

    try:
        extracted = extract_from_bank_statement_image(content, file.content_type)
    except AIExtractionError as exc:
        raise HTTPException(422, str(exc))

    # Verificar duplicados
    duplicates = _find_duplicates(
        db,
        current_user["id"],
        extracted.merchant,
        extracted.amount,
        extracted.expense_date,
    )

    return _build_preview(extracted, source="extrato", raw_input=None, duplicates=duplicates)


def _parse_csv_statement(content: bytes, db: Session, user_id: UUID) -> tuple[list[dict], list[str]]:
    text_content = content.decode("utf-8", errors="ignore")
    dialect = _detect_csv_dialect(text_content)
    reader = csv.reader(io.StringIO(text_content), dialect=dialect)

    try:
        headers = next(reader)
    except StopIteration:
        return [], ["CSV vazio"]

    # Encontrar colunas
    date_idx = _find_column(headers, BANK_CSV_COLUMNS["date"])
    desc_idx = _find_column(headers, BANK_CSV_COLUMNS["description"])
    amount_idx = _find_column(headers, BANK_CSV_COLUMNS["amount"])

    if date_idx is None or desc_idx is None or amount_idx is None:
        return [], [f"Colunas não reconhecidas. Cabeçalhos: {headers}. Esperado: data, descrição, valor."]

    created = []
    errors = []

    for row_num, row in enumerate(reader, start=2):
        try:
            if len(row) <= max(date_idx, desc_idx, amount_idx):
                errors.append(f"Linha {row_num}: colunas insuficientes")
                continue

            expense_date = _parse_date(row[date_idx])
            if not expense_date:
                errors.append(f"Linha {row_num}: data inválida '{row[date_idx]}'")
                continue

            description = row[desc_idx].strip()
            if not description:
                errors.append(f"Linha {row_num}: descrição vazia")
                continue

            amount = _parse_amount(row[amount_idx])
            if amount is None:
                errors.append(f"Linha {row_num}: valor inválido '{row[amount_idx]}'")
                continue
            # Só processar débitos (valores negativos = saídas)
            if amount >= 0:
                # Crédito/entrada (salário, etc.) - ignorar
                continue
            amount = abs(amount)  # Guardar como positivo

            # Só processar débitos (valores negativos ou saídas)
            # Se o CSV tem coluna de débito/crédito separado, usar essa lógica
            # Por agora, assumir que valor positivo = débito (gasto)

            merchant = description[:100]  # Limitar tamanho
            category = _categorize_from_description(description)

            raw_input = f"Extrato CSV: {description} | {amount}€"

            row_data = db.execute(
                text("""
                    INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id, account_id, notes)
                    VALUES (:merchant, :amount, 'EUR', :expense_date, :category, 'extrato', :raw_input, :user_id, NULL, NULL)
                    RETURNING id, merchant, amount, currency, expense_date, category, source, raw_input, account_id, notes, created_at
                """),
                {
                    "merchant": merchant,
                    "amount": float(amount),
                    "expense_date": expense_date,
                    "category": category,
                    "raw_input": raw_input,
                    "user_id": str(user_id),
                },
            ).mappings().one()
            db.commit()
            created.append(dict(row_data))

        except Exception as exc:
            errors.append(f"Linha {row_num}: {exc}")

    return created, errors


def _parse_ofx_statement(content: bytes, db: Session, user_id: UUID) -> tuple[list[dict], list[str]]:
    """Parsing básico de OFX (formato SGML-like)."""
    text_content = content.decode("utf-8", errors="ignore")
    created = []
    errors = []

    # OFX tem estrutura: <STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20240115</DTPOSTED><TRNAMT>-50.00</TRNAMT><MEMO>SUPERMERCADO</MEMO></STMTTRN>
    import re

    # Encontrar transações
    stmtrn_pattern = re.compile(r"<STMTTRN>(.*?)</STMTTRN>", re.DOTALL | re.IGNORECASE)
    transactions = stmtrn_pattern.findall(text_content)

    for i, trn in enumerate(transactions):
        try:
            trntype = re.search(r"<TRNTYPE>(.*?)</TRNTYPE>", trn, re.IGNORECASE)
            dtposted = re.search(r"<DTPOSTED>(.*?)</DTPOSTED>", trn, re.IGNORECASE)
            trnamt = re.search(r"<TRNAMT>(.*?)</TRNAMT>", trn, re.IGNORECASE)
            memo = re.search(r"<MEMO>(.*?)</MEMO>", trn, re.IGNORECASE)
            name = re.search(r"<NAME>(.*?)</NAME>", trn, re.IGNORECASE)

            if not dtposted or not trnamt:
                errors.append(f"Transação {i}: campos obrigatórios em falta")
                continue

            # Só processar débitos
            if trntype and trntype.group(1).strip().upper() not in ("DEBIT", "DEB", "WITHDRAWAL", "POS", "CHECK"):
                continue

            amount = _parse_amount(trnamt.group(1))
            if amount is None or amount <= 0:
                continue

            # Data: formato OFX YYYYMMDD ou YYYYMMDDHHMMSS
            date_str = dtposted.group(1).strip()[:8]
            try:
                expense_date = date(int(date_str[:4]), int(date_str[4:6]), int(date_str[6:8]))
            except Exception:
                errors.append(f"Transação {i}: data inválida '{date_str}'")
                continue

            description = (memo.group(1).strip() if memo else name.group(1).strip() if name else "Extrato bancário")[:100]
            if not description:
                continue

            category = _categorize_from_description(description)
            merchant = description
            raw_input = f"Extrato OFX: {description} | {amount}€"

            row_data = db.execute(
                text("""
                    INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id, account_id, notes)
                    VALUES (:merchant, :amount, 'EUR', :expense_date, :category, 'extrato', :raw_input, :user_id, NULL, NULL)
                    RETURNING id, merchant, amount, currency, expense_date, category, source, raw_input, account_id, notes, created_at
                """),
                {
                    "merchant": merchant,
                    "amount": float(amount),
                    "expense_date": expense_date,
                    "category": category,
                    "raw_input": raw_input,
                    "user_id": str(user_id),
                },
            ).mappings().one()
            db.commit()
            created.append(dict(row_data))

        except Exception as exc:
            errors.append(f"Transação {i}: {exc}")

    return created, errors

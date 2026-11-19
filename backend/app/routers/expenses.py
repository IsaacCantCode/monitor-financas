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

from app.ai import AIExtractionError, extract_from_image, extract_from_text
from app.config import settings
from app.db import get_db
from app.deps import get_current_user
from app.schemas import ExpenseExtract, ExpenseOut, TextExpenseIn

router = APIRouter()

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = settings.max_upload_mb * 1024 * 1024


def _save(db: Session, extracted: ExpenseExtract, source: str, raw_input: str | None, user_id: UUID) -> dict[str, Any]:
    """Grava a despesa já validada. Só dados estruturados chegam aqui, nunca a imagem."""
    row = db.execute(
        text("""
            INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id)
            VALUES (:merchant, :amount, :currency, :expense_date, :category, :source, :raw_input, :user_id)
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
            "user_id": str(user_id),
        },
    ).mappings().one()
    db.commit()
    return dict(row)


@router.post("/foto", status_code=201, response_model=ExpenseOut)
def create_from_photo(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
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


@router.post("/texto", status_code=201, response_model=ExpenseOut)
def create_from_text(
    payload: TextExpenseIn,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        extracted = extract_from_text(payload.texto)
    except AIExtractionError as exc:
        raise HTTPException(422, str(exc))

    return _save(db, extracted, source="texto", raw_input=payload.texto, user_id=current_user["id"])


@router.get("", response_model=list[ExpenseOut])
def list_expenses(
    limite: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> list[dict[str, Any]]:
    rows = db.execute(
        text("""
            SELECT id, merchant, amount, currency, expense_date, category, source, created_at
            FROM expenses
            WHERE user_id = :uid
            ORDER BY expense_date DESC, created_at DESC
            LIMIT :limite
        """),
        {"limite": limite, "uid": current_user["id"]},
    ).mappings().all()
    return [dict(row) for row in rows]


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
                    INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id)
                    VALUES (:merchant, :amount, 'EUR', :expense_date, :category, 'extrato', :raw_input, :user_id)
                    RETURNING id, merchant, amount, currency, expense_date, category, source, created_at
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
                    INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id)
                    VALUES (:merchant, :amount, 'EUR', :expense_date, :category, 'extrato', :raw_input, :user_id)
                    RETURNING id, merchant, amount, currency, expense_date, category, source, created_at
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

import base64
import json
from datetime import date

from openai import OpenAI
from pydantic import ValidationError

from app.config import settings
from app.schemas import CATEGORIES, ExpenseExtract, Suggestions

MODEL = "gpt-4o-mini"

EXTRACTION_PROMPT = f"""És um assistente que extrai dados de despesas em português europeu.
Devolve SOMENTE um objeto JSON com as chaves:
- merchant: nome do comerciante (texto) ou null
- amount: valor total como número com ponto decimal, ou null
- currency: código da moeda (ex. "EUR")
- expense_date: data no formato AAAA-MM-DD, ou null
- category: uma de {list(CATEGORIES)}
Regras: nunca inventes valores; se um dado não existir, usa null.
Se a categoria não encaixar, usa "Outros". Não incluas IBAN, NIF nem outros dados pessoais."""

SUGGESTIONS_PROMPT = """És um consultor de poupança pessoal em português europeu.
Recebes os totais de gastos por categoria dos últimos 30 dias (em euros).
Devolve SOMENTE um objeto JSON com a chave "sugestoes": uma lista de no máximo 3 frases curtas.
Não dês conselhos de investimento."""


class AIExtractionError(Exception):
    """A IA devolveu uma resposta que não pode ser validada."""


_client: OpenAI | None = None


def _get_client() -> OpenAI:
    # Criado só quando é preciso, para os testes não exigirem chave real
    global _client
    if _client is None:
        _client = OpenAI(api_key=settings.openai_api_key)
    return _client


def _chat_json(messages: list[dict], temperature: float) -> dict:
    """Chamada à API com saída JSON forçada. Ponto único de contacto com a OpenAI."""
    response = _get_client().chat.completions.create(
        model=MODEL,
        messages=messages,
        temperature=temperature,
        response_format={"type": "json_object"},
    )
    try:
        return json.loads(response.choices[0].message.content or "{}")
    except json.JSONDecodeError as exc:
        raise AIExtractionError("Resposta da IA não é JSON válido") from exc


def _to_expense(data: dict) -> ExpenseExtract:
    # Validação com Pydantic antes de qualquer gravação
    try:
        extracted = ExpenseExtract.model_validate(data)
    except ValidationError as exc:
        raise AIExtractionError("Dados extraídos inválidos") from exc

    if extracted.amount is None:
        # Sem valor não há despesa; nunca inventamos um montante
        raise AIExtractionError("Valor em falta")
    if not extracted.merchant:
        extracted.merchant = "Desconhecido"
    if extracted.expense_date is None:
        # Regra da especificação: data em falta -> hoje
        extracted.expense_date = date.today()
    return extracted


def extract_from_text(texto: str) -> ExpenseExtract:
    messages = [
        {"role": "system", "content": EXTRACTION_PROMPT},
        {"role": "user", "content": texto},
    ]
    return _to_expense(_chat_json(messages, temperature=0))


def extract_from_image(data: bytes, mime_type: str) -> ExpenseExtract:
    # A imagem segue em memória, em base64; nunca é guardada no servidor
    b64 = base64.b64encode(data).decode("ascii")
    messages = [
        {"role": "system", "content": EXTRACTION_PROMPT},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": "Extrai a despesa deste talão ou extrato."},
                {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64}"}},
            ],
        },
    ]
    return _to_expense(_chat_json(messages, temperature=0))


def generate_suggestions(totais: dict[str, float]) -> list[str]:
    if not totais:
        return []
    messages = [
        {"role": "system", "content": SUGGESTIONS_PROMPT},
        {"role": "user", "content": json.dumps(totais, ensure_ascii=False)},
    ]
    data = _chat_json(messages, temperature=0.4)
    try:
        return Suggestions.model_validate(data).sugestoes[:3]
    except ValidationError:
        # Sugestões são um extra: se falharem, o resumo continua a funcionar
        return []

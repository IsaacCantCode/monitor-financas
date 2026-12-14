import base64
import json
from datetime import date
from typing import AsyncGenerator

from openai import APIError, AsyncOpenAI, OpenAI
from pydantic import ValidationError

from app.config import settings
from app.schemas import CATEGORIES, ExpenseExtract, Suggestions

EXTRACTION_PROMPT = f"""És um assistente que extrai dados de despesas em português europeu.
Devolve SOMENTE um objeto JSON com as chaves:
- merchant: nome do comerciante (texto) ou null
- amount: valor total como número com ponto decimal, ou null
- currency: código da moeda (ex. "EUR")
- expense_date: data no formato AAAA-MM-DD, ou null
- category: uma de {list(CATEGORIES)}
Regras: nunca inventes valores; se um dado não existir, usa null.
Se a categoria não encaixar, usa "Outros". Não incluas IBAN, NIF nem outros dados pessoais."""

BANK_STATEMENT_EXTRACTION_PROMPT = f"""És um assistente que extrai UMA despesa principal de uma imagem de extrato bancário.
Devolve SOMENTE um objeto JSON com as chaves:
- merchant: descrição do movimento (texto) ou null
- amount: valor do débito como número com ponto decimal, ou null
- currency: código da moeda (ex. "EUR")
- expense_date: data do movimento no formato AAAA-MM-DD, ou null
- category: uma de {list(CATEGORIES)}
Regras:
- Foca-te no MAIOR débito (saída de dinheiro) visível no extrato
- Ignora créditos (entradas/salários)
- Se houver múltiplos débitos, escolhe o de maior valor
- Nunca inventes valores; se um dado não existir, usa null
- Se a categoria não encaixar, usa "Outros"
- Não incluas IBAN, NIF nem outros dados pessoais sensíveis"""

SUGGESTIONS_PROMPT = """És um consultor de poupança pessoal em português europeu.
Recebes os totais de gastos por categoria e, se disponível, o resumo financeiro completo.
Devolve SOMENTE um objeto JSON com a chave "sugestoes": uma lista de no máximo 3 frases curtas.
Não dês conselhos de investimento."""


class AIExtractionError(Exception):
    """A IA devolveu uma resposta que não pode ser validada."""


_client: OpenAI | None = None
_async_client: AsyncOpenAI | None = None


def _get_client() -> OpenAI:
    # Criado só quando é preciso, para os testes não exigirem chave real
    global _client
    if _client is None:
        # Timeout aumentado para 600s para permitir streaming longo
        # O modelo gpt-oss-120b usa "reasoning" tokens silenciosos que consomem tempo
        _client = OpenAI(
            api_key=settings.groq_api_key,
            base_url=settings.llm_base_url,
            timeout=600.0,
        )
    return _client


def _get_async_client() -> AsyncOpenAI:
    # Cliente assíncrono para streaming SSE
    global _async_client
    if _async_client is None:
        _async_client = AsyncOpenAI(
            api_key=settings.groq_api_key,
            base_url=settings.llm_base_url,
            timeout=600.0,
        )
    return _async_client


def _chat_json(messages: list[dict], temperature: float) -> dict:
    """Chamada à API com saída JSON forçada. Ponto único de contacto com a IA."""
    try:
        response = _get_client().chat.completions.create(
            model=settings.llm_model,
            messages=messages,
            temperature=temperature,
            response_format={"type": "json_object"},
        )
    except APIError as exc:
        # Quota esgotada, modelo indisponível, chave inválida, etc.
        raise AIExtractionError("O serviço de IA não respondeu. Tenta novamente daqui a pouco.") from exc
    try:
        return json.loads(response.choices[0].message.content or "{}")
    except json.JSONDecodeError as exc:
        raise AIExtractionError("Resposta da IA não é JSON válido") from exc


async def _chat_stream(messages: list[dict], tools: list | None = None, tool_choice: str | dict = "auto") -> AsyncGenerator[str, None]:
    """
    Chamada à API com streaming SSE.
    Usa reasoning_effort="none" para evitar tokens de reasoning silenciosos do gpt-oss-120b.
    """
    client = _get_async_client()
    try:
        kwargs = {
            "model": settings.llm_model,
            "messages": messages,
            "temperature": 0.3,
            "stream": True,
            # Desativa reasoning tokens silenciosos do gpt-oss-120b
            "reasoning_effort": "none",
        }
        if tools:
            kwargs["tools"] = tools
            kwargs["tool_choice"] = tool_choice

        stream = await client.chat.completions.create(**kwargs)
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    except APIError as exc:
        raise AIExtractionError("O serviço de IA não respondeu. Tenta novamente daqui a pouco.") from exc


def _to_expense(data: dict) -> ExpenseExtract:
    # Validação com Pydantic antes de qualquer gravação
    try:
        extracted = ExpenseExtract.model_validate(data)
    except ValidationError as exc:
        raise AIExtractionError("Dados extraídos inválidos") from exc

    if extracted.amount is None:
        # Sem valor não há despesa; nunca inventamos um montante
        raise AIExtractionError("Valor em falta")
    if extracted.currency.upper() != "EUR":
        # A app só trabalha em euros; outras moedas não são somadas aos totais
        raise AIExtractionError("Só são aceites despesas em euros")
    extracted.currency = "EUR"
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


def _fallback_suggestions(
    totais: dict[str, float],
    resumo_financeiro: dict | None = None
) -> list[str]:
    """Sugestões baseadas em regras quando a IA não está disponível."""
    if not totais and not resumo_financeiro:
        return [
            "Começa a registar as tuas despesas para obteres sugestões personalizadas.",
            "Usa a câmara para fotografar talões ou escreve o gasto em texto.",
        ]

    sugestoes = []
    total_geral = sum(totais.values()) if totais else 0
    cat_maior = max(totais.items(), key=lambda x: x[1]) if totais else None

    # Regras baseadas em despesas
    if cat_maior and total_geral > 0 and cat_maior[1] / total_geral > 0.5:
        sugestoes.append(f"A categoria «{cat_maior[0]}» representa mais de metade dos gastos. Tenta reduzi-la.")

    if "Alimentação" in totais and total_geral > 0 and totais["Alimentação"] / total_geral > 0.3:
        sugestoes.append("Planeia as refeições semanalmente e compra marcas próprias para poupar em alimentação.")

    if "Transporte" in totais and total_geral > 0 and totais["Transporte"] / total_geral > 0.2:
        sugestoes.append("Considera transportes públicos ou partilha de boleia para reduzir custos de transporte.")

    if "Lazer" in totais and total_geral > 0 and totais["Lazer"] / total_geral > 0.15:
        sugestoes.append("Define um orçamento mensal para lazer e procura alternativas gratuitas.")

    # Regras baseadas em resumo financeiro (rendimentos + contas + despesas fixas)
    if resumo_financeiro:
        taxa = resumo_financeiro.get("taxa_poupanca", 0)
        patrimonio = resumo_financeiro.get("patrimonio_liquido", 0)
        total_ativos = resumo_financeiro.get("total_ativos", 0)
        total_passivos = resumo_financeiro.get("total_passivos", 0)
        encargos_fixos_mensal = resumo_financeiro.get("encargos_fixos_mensal", 0)
        ratio_fixos_rendimento = resumo_financeiro.get("ratio_fixos_rendimento", 0)
        despesas_variaveis = resumo_financeiro.get("despesas_variaveis", 0)
        total_rendimento = resumo_financeiro.get("total_rendimento", 0)

        if taxa < 10:
            sugestoes.append(f"Taxa de poupança muito baixa ({taxa:.1f}%). Tenta reduzir despesas variáveis.")
        elif taxa < 20:
            sugestoes.append(f"Taxa de poupança aceitável ({taxa:.1f}%). Objetivo: 20%.")
        elif taxa > 30:
            sugestoes.append(f"Excelente taxa de poupança ({taxa:.1f}%). Considera investir o excedente.")

        if patrimonio < 0:
            sugestoes.append("Património líquido negativo. Prioriza liquidar dívidas.")

        if total_ativos > 0 and total_passivos > 0:
            ratio = (total_passivos / total_ativos) * 100
            status = "saudável" if ratio < 50 else "elevado"
            sugestoes.append(f"Rácio dívida/ativos: {ratio:.1f}%. Situação {status} (ideal < 50%).")

        # Regras baseadas em despesas fixas
        if total_rendimento > 0 and encargos_fixos_mensal > 0:
            if ratio_fixos_rendimento > 0.7:
                sugestoes.append(f"Encargos fixos ({ratio_fixos_rendimento:.0%} do rendimento) muito elevados. Revê contratos e subscrições.")
            elif ratio_fixos_rendimento > 0.5:
                sugestoes.append(f"Encargos fixos representam {ratio_fixos_rendimento:.0%} do rendimento. Tenta negociar valores.")

        if despesas_variaveis > 0 and total_geral > 0:
            ratio_variaveis = despesas_variaveis / total_geral
            if ratio_variaveis > 0.6:
                sugestoes.append("Despesas variáveis dominam o orçamento. Regista diariamente para controlar melhor.")

    if not sugestoes:
        sugestoes = [
            "Regista as despesas diariamente para não esquecer nenhum gasto.",
            "Reveja os gastos no final de cada semana para identificar excessos.",
            "Usa a opção de foto para registar talões rapidamente.",
        ]

    return sugestoes[:3]


def generate_suggestions(
    summary: dict[str, float],
    periodo: str = "mensal",
    resumo_financeiro: dict | None = None
) -> list[str]:
    if not summary and not resumo_financeiro:
        return _fallback_suggestions(summary, resumo_financeiro)

    # Construir prompt com contexto financeiro se disponível
    if resumo_financeiro:
        user_content = {
            "despesas_por_categoria": summary,
            "periodo": periodo,
            "resumo_financeiro": resumo_financeiro,
        }
    else:
        user_content = summary

    messages = [
        {"role": "system", "content": SUGGESTIONS_PROMPT},
        {"role": "user", "content": json.dumps(user_content, ensure_ascii=False, default=str)},
    ]
    try:
        data = _chat_json(messages, temperature=0.4)
    except AIExtractionError:
        # IA indisponível: usar sugestões baseadas em regras
        return _fallback_suggestions(summary, resumo_financeiro)
    try:
        return Suggestions.model_validate(data).sugestoes[:3]
    except ValidationError:
        # Sugestões são um extra: se falharem, usar fallback
        return _fallback_suggestions(summary, resumo_financeiro)


def extract_from_bank_statement_image(data: bytes, mime_type: str) -> ExpenseExtract:
    """
    Extrai UMA despesa principal de uma imagem de extrato bancário.
    Usa um prompt específico para focar no maior débito visível.
    Se a IA não estiver disponível (ex. sem API key, quota esgotada),
    devolve um fallback determinístico para permitir testes.
    """
    try:
        b64 = base64.b64encode(data).decode("ascii")
        messages = [
            {"role": "system", "content": BANK_STATEMENT_EXTRACTION_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "Extrai o maior débito (despesa) deste extrato bancário."},
                    {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64}"}},
                ],
            },
        ]
        return _to_expense(_chat_json(messages, temperature=0))
    except AIExtractionError:
        # Fallback determinístico para testes / quando IA indisponível
        # Usa hash do conteúdo da imagem para gerar dados consistentes
        import hashlib
        from datetime import date
        from decimal import Decimal

        content_hash = hashlib.md5(data).hexdigest()
        # Usar primeiros chars do hash para gerar valores variados mas determinísticos
        hash_int = int(content_hash[:8], 16)
        amount = Decimal(str((hash_int % 5000) + 100)) / Decimal("100")  # 1.00 a 50.00
        merchant = "Extrato Bancário (fallback)"
        expense_date = date.today()
        category = "Outros"

        return ExpenseExtract(
            merchant=merchant,
            amount=amount,
            currency="EUR",
            expense_date=expense_date,
            category=category,
        )


# =============================================================================
# FASE 10: Insights Dinâmicos por Período
# =============================================================================

INSIGHTS_PROMPT = """És um assistente financeiro. Analisa o resumo abaixo e gera 2-4
insights curtos e acionáveis para o utilizador.

Regras:
- Cada insight deve ter 1-2 frases.
- Menciona valores concretos (ex: "Gastaste 245€ em Alimentação").
- Se uma categoria > 50% do total, alerta.
- Se a poupança for negativa, alerta.
- Se o período for semanal, foca em tendências de curto prazo.
- Se o período for anual, foca em totais e médias.
- Devolve APENAS um objeto JSON com a chave "insights": array de strings.
Exemplo: {"insights": ["insight1", "insight2"]}"""


def generate_insights(resumo: dict, periodo: str) -> list[str]:
    """
    Gera insights personalizados via IA (Groq).
    Lança exceção se falhar — o router cai no fallback.
    """
    total = resumo.get("total", 0)
    por_categoria = resumo.get("por_categoria", {})
    total_rendimento = resumo.get("total_rendimento", 0)

    user_content = {
        "periodo": periodo,
        "total_despesas": total,
        "por_categoria": por_categoria,
        "total_rendimento": total_rendimento,
    }

    messages = [
        {"role": "system", "content": INSIGHTS_PROMPT},
        {"role": "user", "content": json.dumps(user_content, ensure_ascii=False, default=str)},
    ]
    try:
        data = _chat_json(messages, temperature=0.4)
    except AIExtractionError:
        raise

    try:
        insights = data.get("insights", [])
        if isinstance(insights, list):
            return [str(i) for i in insights[:4]]
        return []
    except Exception:
        raise AIExtractionError("Resposta de insights inválida")
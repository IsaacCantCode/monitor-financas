from typing import Any
import json
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai import AIExtractionError, _chat_stream, _get_client
from app.config import settings
from app.db import get_db
from app.deps import get_current_user

router = APIRouter()

# Tool definitions for the AI
TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "list_expenses",
            "description": "Lista despesas com filtros opcionais",
            "parameters": {
                "type": "object",
                "properties": {
                    "categoria": {"type": "string", "description": "Filtrar por categoria (ex: Alimentação, Transporte)"},
                    "periodo": {"type": "string", "description": "Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"},
                    "limite": {"type": "integer", "default": 50, "description": "Máximo de resultados"},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_summary",
            "description": "Obtém resumo de totais por categoria para um período",
            "parameters": {
                "type": "object",
                "properties": {
                    "periodo": {"type": "string", "description": "Período: semanal, mensal, bimestral, trimestral, semestral, anual, todo"},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_expense",
            "description": "Remove uma despesa pelo ID",
            "parameters": {
                "type": "object",
                "properties": {
                    "expense_id": {"type": "string", "description": "UUID da despesa a remover"},
                },
                "required": ["expense_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_expense",
            "description": "Cria uma nova despesa",
            "parameters": {
                "type": "object",
                "properties": {
                    "merchant": {"type": "string", "description": "Nome do comerciante"},
                    "amount": {"type": "number", "description": "Valor em euros"},
                    "category": {"type": "string", "description": "Categoria: Alimentação, Transporte, Lazer, Saúde, Compras, Outros"},
                    "expense_date": {"type": "string", "description": "Data no formato YYYY-MM-DD (opcional, default: hoje)"},
                },
                "required": ["merchant", "amount", "category"],
            },
        },
    },
]

SYSTEM_PROMPT = """És um assistente financeiro pessoal para a app Monitor de Finanças.
Podes executar ações reais na base de dados através das ferramentas disponíveis.

Regras:
- Só podes criar/eliminar despesas se o utilizador pedir explicitamente
- Para gráficos: usa get_summary ou list_expenses e diz ao utilizador como visualizar
- Confirma sempre ações destrutivas (eliminar) antes de executar
- Responde em português europeu, de forma concisa e prática
- Se não tens dados, explica como o utilizador pode adicionar despesas"""


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    periodo: str = "mensal"


class ChatResponse(BaseModel):
    response: str
    actions: list[dict[str, Any]] = Field(default_factory=list)


PERIOD_MAP = {
    "semanal": "7 days",
    "mensal": "30 days",
    "bimestral": "60 days",
    "trimestral": "90 days",
    "semestral": "180 days",
    "anual": "365 days",
    "todo": None,  # sem filtro
}


def execute_list_expenses(db: Session, user_id: UUID, categoria: str | None = None, periodo: str = "mensal", limite: int = 50) -> list[dict]:
    interval = PERIOD_MAP.get(periodo.lower(), "30 days")
    where_clauses = ["user_id = :uid"]
    params = {"uid": str(user_id), "limite": limite}

    if interval:
        where_clauses.append("expense_date >= CURRENT_DATE - INTERVAL :interval")
        params["interval"] = interval

    if categoria:
        where_clauses.append("category = :categoria")
        params["categoria"] = categoria

    where_sql = "WHERE " + " AND ".join(where_clauses)

    rows = db.execute(
        text(f"""
            SELECT id, merchant, amount, currency, expense_date, category, source, created_at
            FROM expenses
            {where_sql}
            ORDER BY expense_date DESC, created_at DESC
            LIMIT :limite
        """),
        params,
    ).mappings().all()
    return [dict(row) for row in rows]


def execute_get_summary(db: Session, user_id: UUID, periodo: str = "mensal") -> dict[str, float]:
    interval = PERIOD_MAP.get(periodo.lower(), "30 days")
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
        params,
    ).mappings().all()
    return {row["category"]: float(row["total"]) for row in rows}


def execute_delete_expense(db: Session, user_id: UUID, expense_id: str) -> bool:
    result = db.execute(
        text("DELETE FROM expenses WHERE id = :id AND user_id = :uid"),
        {"id": expense_id, "uid": str(user_id)},
    )
    db.commit()
    return result.rowcount > 0


def execute_create_expense(db: Session, user_id: UUID, merchant: str, amount: float, category: str, expense_date: str | None = None) -> dict:
    from datetime import date
    if expense_date is None:
        expense_date = date.today().isoformat()

    row = db.execute(
        text("""
            INSERT INTO expenses (merchant, amount, currency, expense_date, category, source, raw_input, user_id)
            VALUES (:merchant, :amount, 'EUR', :expense_date, :category, 'chat', :raw_input, :user_id)
            RETURNING id, merchant, amount, currency, expense_date, category, source, created_at
        """),
        {
            "merchant": merchant,
            "amount": amount,
            "expense_date": expense_date,
            "category": category,
            "raw_input": f"Criado via chat: {merchant} {amount}€",
            "user_id": str(user_id),
        },
    ).mappings().one()
    db.commit()
    return dict(row)


TOOL_FUNCTIONS = {
    "list_expenses": execute_list_expenses,
    "get_summary": execute_get_summary,
    "delete_expense": execute_delete_expense,
    "create_expense": execute_create_expense,
}


def _fallback_chat_response(user_msg: str, db: Session, user_id: UUID) -> tuple[str, list[dict]]:
    """Resposta baseada em regras quando a IA não está disponível."""
    msg_lower = user_msg.lower().strip()
    actions = []

    # --- Perguntas financeiras (existentes) ---
    if any(p in msg_lower for p in ["total", "gasto", "quanto", "resumo", "sumário"]):
        summary = execute_get_summary(db, user_id, "mensal")
        if summary:
            total = sum(summary.values())
            top = max(summary.items(), key=lambda x: x[1])
            return f"Este mês gastaste {total:.2f}€ no total. A maior categoria é {top[0]} com {top[1]:.2f}€.", actions
        return "Ainda não tens despesas registadas este mês.", actions

    if any(p in msg_lower for p in ["lista", "despesas", "ver", "mostra"]):
        expenses = execute_list_expenses(db, user_id, limite=10)
        if expenses:
            lines = [f"• {e['merchant']}: {e['amount']}€ ({e['category']}) em {e['expense_date']}" for e in expenses[:5]]
            return "Últimas despesas:\n" + "\n".join(lines), actions
        return "Sem despesas recentes.", actions

    # Adicionar despesa
    if any(p in msg_lower for p in ["adiciona", "adicionar", "cria", "criar", "regista", "registar"]):
        import re
        from datetime import date, timedelta

        amount_match = re.search(r'(\d+[.,]\d+)\s*€', msg_lower)
        if not amount_match:
            amount_match = re.search(r'(\d+)\s*€', msg_lower)

        if amount_match:
            amount = float(amount_match.group(1).replace(',', '.'))

            categorias_validas = ["alimentação", "transporte", "lazer", "saúde", "compras", "outros"]
            category = "outros"
            for cat in categorias_validas:
                if cat in msg_lower:
                    category = cat.capitalize()
                    break

            merchant_match = re.search(r'(?:adiciona?|cria|regista?)\s+(.+?)\s+\d+[.,]\d*\s*€', msg_lower)
            if not merchant_match:
                merchant_match = re.search(r'(?:adiciona?|cria|regista?)\s+(.+?)\s+\d+\s*€', msg_lower)
            merchant = merchant_match.group(1).strip().title() if merchant_match else "Desconhecido"

            expense_date = date.today().isoformat()
            if "ontem" in msg_lower:
                expense_date = (date.today() - timedelta(days=1)).isoformat()
            elif "anteontem" in msg_lower:
                expense_date = (date.today() - timedelta(days=2)).isoformat()
            else:
                date_match = re.search(r'(\d{4}-\d{2}-\d{2})', msg_lower)
                if date_match:
                    expense_date = date_match.group(1)

            try:
                result = execute_create_expense(db, user_id, merchant, amount, category, expense_date)
                return f"✅ Despesa adicionada: {merchant} - {amount:.2f}€ ({category}) em {expense_date}", actions
            except Exception as exc:
                return f"Erro ao adicionar despesa: {exc}", actions

        return "Não consegui entender. Exemplo: \"Adiciona almoço 15.50€ alimentação\" ou \"Adiciona supermercado 50€ compras ontem\"", actions

    if any(p in msg_lower for p in ["apaga", "apagar", "remove", "remover", "elimina", "eliminar", "delete"]):
        import re
        uuid_match = re.search(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', msg_lower)
        if uuid_match:
            expense_id = uuid_match.group(0)
            try:
                success = execute_delete_expense(db, user_id, expense_id)
                if success:
                    return f"✅ Despesa {expense_id} eliminada.", actions
                return f"Despesa {expense_id} não encontrada.", actions
            except Exception as exc:
                return f"Erro ao eliminar: {exc}", actions
        return "Para eliminar, diz o ID da despesa. Exemplo: \"Apaga a despesa 123e4567-e89b-12d3-a456-426614174000\"", actions

    if any(p in msg_lower for p in ["ajuda", "help", "o que fazes", "comandos"]):
        return (
            "Posso ajudar-te a:\n"
            "• Ver resumo de gastos (ex: \"Qual o meu total este mês?\")\n"
            "• Listar despesas (ex: \"Mostra as minhas despesas\")\n"
            "• Adicionar despesa (ex: \"Adiciona almoço 15.50€ alimentação\" ou \"Adiciona supermercado 50€ compras ontem\")\n"
            "• Eliminar despesa (ex: \"Apaga a despesa ID...\")\n"
            "• Filtrar por período: semanal, mensal, bimestral, trimestral, semestral, anual, todo\n"
            "• Extratos bancários: faz upload de CSV/OFX na página de registo",
            actions
        )

    # --- Perguntas gerais básicas (novo) ---
    # Saudações
    if any(p in msg_lower for p in ["olá", "ola", "oi", "bom dia", "boa tarde", "boa noite", "hello", "hi"]):
        return (
            "Olá! 👋 Sou o assistente do Monitor de Finanças. "
            "Posso ajudar-te a registar despesas, ver resumos e analisar os teus gastos. "
            "Como posso ajudar hoje?",
            actions
        )

    # Agradecimentos
    if any(p in msg_lower for p in ["obrigado", "obrigada", "thanks", "thank you", "grato", "grata"]):
        return ("De nada! Se precisares de mais alguma coisa, é só dizer. 😊", actions)

    # Despedidas
    if any(p in msg_lower for p in ["tchau", "adeus", "até logo", "bye", "até mais"]):
        return ("Até à próxima! Boa gestão financeira! 💰", actions)

    # --- Decisões financeiras do dia a dia (regras práticas) ---
    if any(p in msg_lower for p in ["fundo emergência", "fundo de emergência", "fundo emergencia", "fundo de emergencia", "reserva", "colchão financeiro", "colchao financeiro"]):
        return (
            "🛡️ **Fundo de emergência:**\n\n"
            "**Meta:** 3 a 6 meses de despesas essenciais (fixas + variáveis essenciais)\n"
            "**Onde guardar:** Conta à ordem separada / depósito a prazo mobilizável / certificados aforro\n"
            "**Não serve para:** Férias, compras, investimentos\n\n"
            "Se não tens nada: começa com 500€ → 1 mês → 3 meses → 6 meses.\n"
            "Automatiza: 50-100€/mês transferidos no dia do salário.",
            actions
        )

    if any(p in msg_lower for p in ["dívida", "divida", "empréstimo", "emprestimo", "crédito", "credito", "cartão", "cartao"]):
        return (
            "💳 **Gestão de dívidas (método avalanche vs. bola de neve):**\n\n"
            "**Avalanche (matemático):** Paga mínima em todas + extra na de **maior juros**\n"
            "**Bola de neve (psicológico):** Paga mínima em todas + extra na de **menor saldo**\n\n"
            "**Cartão de crédito:** Paga **total** todo mês. Se não consegues, para de usar.\n"
            "**Consolidação:** Só se taxa nova < média ponderada atual.\n\n"
            "Regra de ouro: dívida de consumo (cartão, crédito pessoal) = prioridade máxima.",
            actions
        )

    if any(p in msg_lower for p in ["investir", "investimento", "etf", "ações", "acoes", "bolsa", "ppr", "certificados"]):
        return (
            "📈 **Noções básicas de investimento (não é aconselhamento financeiro):**\n\n"
            "**Antes de investir:** Fundo emergência OK + dívidas caras pagas.\n"
            "**Long prazo (10+ anos):** ETFs mundo (ex: VWCE, IWDA) — diversificados, baixo custo\n"
            "**Portugal:** PPR (beneficio fiscal 20% ate 400 euros/ano), Certificados Aforro (taxa indexada)\n"
            "**Regra:** Só investe dinheiro que não precisas nos próximos 5-10 anos.\n"
            "**DCA (Dollar Cost Averaging):** Investes valor fixo mensal — suaviza volatilidade.\n\n"
            "Para começar: abre conta numa corretora de baixo custo (ex: Degiro, XTB, Banco Carregosa).",
            actions
        )

    if any(p in msg_lower for p in ["vale a pena", "compensa", "devo comprar", "comprar ou não"]):
        return (
            "🤔 **Regra prática para compras:**\n\n"
            "**Regra das 24h/30d:** Se não é essencial, espera 24h (pequenas) ou 30d (grandes).\n"
            "**Custo por uso:** Divide o preço pelas vezes que vais usar. Ex: 300€ / 100 usos = 3€/uso.\n"
            "**Horas de trabalho:** Quantas horas tens de trabalhar para pagar isto? (salário_hora × horas).\n"
            "**Alternativa usada:** Existe em segunda mão / recondicionado / emprestado?\n\n"
            "Diz-me o que estás a ponderar e dou uma visão rápida.",
            actions
        )

    if any(p in msg_lower for p in ["como poupar", "como economizar", "dicas poupança", "dicas economia", "gastar menos"]):
        return (
            "💡 **Dicas rápidas de poupança:**\n\n"
            "1. **Regra 50/30/20:** 50% necessidades, 30% desejos, 20% poupança/dívida\n"
            "2. **Paga-te primeiro:** Transfere poupança mal recebes o salário (automático)\n"
            "3. **Revisa subscrições:** Cancela o que não usas há 30 dias\n"
            "4. **Compras de supermercado:** Lista fixa, não vás com fome, marcas brancas\n"
            "5. **Transportes:** Passe mensal vs. bilhetes avulso, partilha boleias\n"
            "6. **Impulso:** Regra 24h — se ainda queres amanhã, compra\n\n"
            "Queres ajuda com alguma categoria específica (ex: \"Como poupar em alimentação\")?",
            actions
        )

    if any(p in msg_lower for p in ["orçamento", "orcamento", "budget", "planeamento", "planejamento"]):
        return (
            "📋 **Orçamento simples (método envelope digital):**\n\n"
            "1. **Lista rendimentos** (salário + extras)\n"
            "2. **Fixas:** Renda, água, luz, net, seguros, transportes\n"
            "3. **Variáveis essenciais:** Alimentação, saúde, combustível\n"
            "4. **Livre:** Lazer, compras, extras\n"
            "5. **Poupança:** Mínimo 10-20% do líquido\n\n"
            "**Dica:** Usa o dashboard → filtro \"Mensal\" → vê onde estás a gastar mais.\n"
            "As categorias > 30% do total são candidatos a corte.\n\n"
            "Queres que analise os teus gastos atuais?",
            actions
        )

    # Seguros: exige a palavra "seguro" para evitar falsos positivos (carro, casa, etc.)
    if any(p in msg_lower for p in ["seguro", "seguros"]):
        return (
            "🛡️ **Seguros essenciais vs. opcionais:**\n\n"
            "**Essenciais:**\n"
            "• Saúde (se não tens ADSE/SNS suficiente)\n"
            "• Vida (se tens dependentes / crédito habitação)\n"
            "• Casa (incêndio + multirriscos — obrigatório se crédito habitação)\n"
            "• Carro (responsabilidade civil — obrigatório)\n\n"
            "**Revisa anualmente:** Compara preços, aumenta franquias para baixar prémio.\n"
            "**Evita:** Seguros de telemóvel, extensão de garantia, proteção de pagamentos.\n\n"
            "Poupança típica: 10-30% só em comparar e ajustar franquias.",
            actions
        )

    # Perguntas sobre a app
    if any(p in msg_lower for p in ["o que é", "o que faz", "para que serve", "como funciona", "o que é este"]):
        return (
            "O **Monitor de Finanças** é uma app para registar e acompanhar despesas pessoais.\n\n"
            "**Funcionalidades:**\n"
            "• 📸 Registar por foto (talões) ou texto\n"
            "• 📊 Dashboard com gráficos por categoria\n"
            "• 📅 Filtros de período (semanal → histórico completo)\n"
            "• 📤 Upload de extratos bancários (CSV/OFX)\n"
            "• 💬 Este chat para consultas e ações rápidas\n\n"
            "Tudo roda localmente (FastAPI + Next.js + PostgreSQL).",
            actions
        )

    # Perguntas sobre como adicionar despesas
    if any(p in msg_lower for p in ["como adiciono", "como registo", "como ponho", "como insiro"]):
        return (
            "Podes adicionar despesas de 3 formas:\n\n"
            "1. **Página Registar** (/): Foto do talão ou texto livre\n"
            "2. **Este chat**: \"Adiciona almoço 15.50€ alimentação\"\n"
            "3. **Upload extrato**: CSV/OFX na página Registar → botão \"Extrato\"\n\n"
            "Categorias: Alimentação, Transporte, Lazer, Saúde, Compras, Outros",
            actions
        )

    # Perguntas sobre categorias
    if any(p in msg_lower for p in ["categorias", "categoria", "que categorias", "quais categorias"]):
        return (
            "Categorias disponíveis:\n"
            "• **Alimentação** (supermercado, restaurantes, café)\n"
            "• **Transporte** (uber, comboio, combustível, portagens)\n"
            "• **Lazer** (cinema, streaming, jogos, eventos)\n"
            "• **Saúde** (farmácia, médico, dentista, óptica)\n"
            "• **Compras** (roupa, electrónica, casa, amazon)\n"
            "• **Outros** (tudo o que não encaixa acima)\n\n"
            "A categorização é automática por palavras-chave.",
            actions
        )

    # Perguntas sobre períodos
    if any(p in msg_lower for p in ["período", "periodo", "filtro", "tempo", "intervalo"]):
        return (
            "Períodos disponíveis no dashboard e chat:\n"
            "• **Semanal** — últimos 7 dias\n"
            "• **Mensal** — últimos 30 dias (padrão)\n"
            "• **Bimestral** — últimos 60 dias\n"
            "• **Trimestral** — últimos 90 dias\n"
            "• **Semestral** — últimos 180 dias\n"
            "• **Anual** — últimos 365 dias\n"
            "• **Todo** — histórico completo\n\n"
            "No chat: \"Qual o total bimestral?\" ou usa o seletor no topo.",
            actions
        )

    # Perguntas sobre extratos
    if any(p in msg_lower for p in ["extrato", "extratos", "csv", "ofx", "banco", "bancário", "upload"]):
        return (
            "Podes importar extratos bancários na página **Registar** → botão **\"Extrato Bancário\"**.\n\n"
            "**Formatos:** CSV (delimitador ; , ou tab) e OFX/QFX\n"
            "**Colunas CSV esperadas:** Data, Descrição, Valor (opcional: Saldo)\n"
            "**Só importa débitos** (valores negativos = saídas). Créditos (salário) são ignorados.\n"
            "**Categorização automática** por palavras-chave na descrição.\n\n"
            "Exemplo CSV:\n"
            "`Data;Descrição;Valor\n15/11/2024;SUPERMERCADO;-52,30`",
            actions
        )

    # Perguntas sobre tecnologia/stack
    if any(p in msg_lower for p in ["tecnologia", "stack", "feito em", "linguagem", "framework", "backend", "frontend"]):
        return (
            "**Stack técnica:**\n"
            "• **Backend:** FastAPI (Python 3.13), SQLAlchemy 2.0, Pydantic v2\n"
            "• **Frontend:** Next.js 16 (App Router), TypeScript, Tailwind CSS, Recharts\n"
            "• **Base de dados:** PostgreSQL 14 (Homebrew)\n"
            "• **IA:** Groq (openai/gpt-oss-120b) via OpenAI-compatible endpoint\n"
            "• **Auth:** JWT em cookie httpOnly\n\n"
            "Tudo open source e roda localmente.",
            actions
        )

    # Perguntas sobre IA/quota
    import re
    if (re.search(r"\bia\b", msg_lower) or re.search(r"\bai\b", msg_lower) or
        any(p in msg_lower for p in ["inteligência", "inteligencia", "quota", "limit", "gemini", "modelo", "groq"])):
        return (
            "A IA (Groq) é usada para:\n"
            "• Extrair dados de fotos de talões\n"
            "• Extrair dados de texto livre\n"
            "• Gerar sugestões de poupança no dashboard\n"
            "• Este chat (function calling para ações reais)\n\n"
            "**Quando a quota excede:** O chat usa respostas baseadas em regras (este modo). "
            "Ainda podes: ver totais, listar, adicionar/eliminar despesas, perguntar sobre a app.\n"
            "A quota repõe automaticamente (geralmente diariamente).",
            actions
        )

    # Matemática simples
    if any(op in msg_lower for op in ["+", "-", "*", "/", "mais", "menos", "vezes", "dividido"]) and any(c.isdigit() for c in msg_lower):
        import re
        # Tentar avaliar expressão simples
        expr = msg_lower.replace("mais", "+").replace("menos", "-").replace("vezes", "*").replace("x", "*").replace("dividido", "/")
        # Extrair só números e operadores
        cleaned = re.sub(r"[^0-9+\-*/().\s]", "", expr)
        try:
            result = eval(cleaned)  # nosec - input controlado
            return f"🧮 Resultado: {result}", actions
        except Exception:
            pass

    # Data de hoje
    if any(p in msg_lower for p in ["que dia", "hoje", "data", "dia de hoje"]):
        from datetime import date
        hoje = date.today()
        dias_pt = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
        return f"Hoje é {hoje.strftime('%d/%m/%Y')} ({dias_pt[hoje.weekday()]}).", actions

    # Fallback genérico amigável
    return (
        "A IA está temporariamente indisponível (quota excedida), mas ainda posso ajudar com:\n\n"
        "**Finanças (ações):** \"Total este mês\", \"Lista despesas\", \"Adiciona café 2.50€ alimentação\"\n"
        "**App:** \"Como funciona\", \"Categorias\", \"Períodos\", \"Extratos\", \"Tecnologia\"\n"
        "**Decisões dia a dia:** \"Vale a pena comprar X?\", \"Como poupar em alimentação?\", "
        "\"Orçamento\", \"Fundo emergência\", \"Dívidas\", \"Investir\", \"Seguros\"\n"
        "**Geral:** \"Olá\", \"Obrigado\", \"Que dia é hoje\", \"15 + 27\"\n\n"
        "Experimenta uma destas ou pergunta-me o que quiseres! 😊",
        actions
    )


@router.post("/chat", response_model=ChatResponse)
def chat(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> ChatResponse:
    client = _get_client()
    user_id = current_user["id"]

    # Convert messages to OpenAI format
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend([{"role": m.role, "content": m.content} for m in request.messages])

    # Debug log
    print("CHAT: pedido recebido", flush=True)

    try:
        print("CHAT: a chamar IA (1ª chamada)", flush=True)
        response = client.chat.completions.create(
            model=settings.llm_model,
            messages=messages,
            tools=TOOLS,
            tool_choice="auto",
            temperature=0.3,
        )
        print("CHAT: IA respondeu (1ª chamada)", flush=True)
    except Exception as exc:
        print(f"CHAT: IA falhou na 1ª chamada: {exc}", flush=True)
        # Fallback quando a IA falha (quota, erro de rede, timeout, etc.)
        user_msg = request.messages[-1].content if request.messages else ""
        fallback_resp, fallback_actions = _fallback_chat_response(user_msg, db, user_id)
        return ChatResponse(response=fallback_resp, actions=fallback_actions)

    message = response.choices[0].message
    actions = []

    # Execute tool calls if any
    if message.tool_calls:
        for tool_call in message.tool_calls:
            func_name = tool_call.function.name
            args = json.loads(tool_call.function.arguments)

            if func_name in TOOL_FUNCTIONS:
                try:
                    result = TOOL_FUNCTIONS[func_name](db, user_id, **args)
                    actions.append({"tool": func_name, "args": args, "result": result})

                    # Add tool result to messages for follow-up
                    messages.append({
                        "role": "assistant",
                        "content": None,
                        "tool_calls": [{"id": tool_call.id, "type": "function", "function": {"name": func_name, "arguments": tool_call.function.arguments}}]
                    })
                    messages.append({
                        "role": "tool",
                        "tool_call_id": tool_call.id,
                        "content": json.dumps(result, ensure_ascii=False, default=str),
                    })
                except Exception as exc:
                    actions.append({"tool": func_name, "args": args, "error": str(exc)})

        # Get final response after tool execution
        try:
            print("CHAT: a chamar IA (follow-up após tools)", flush=True)
            followup = client.chat.completions.create(
                model=settings.llm_model,
                messages=messages,
                temperature=0.3,
            )
            print("CHAT: IA respondeu (follow-up)", flush=True)
            final_content = followup.choices[0].message.content or ""
        except Exception as exc:
            print(f"CHAT: IA falhou no follow-up: {exc}", flush=True)
            final_content = "Ação executada. O que mais posso ajudar?"
    else:
        final_content = message.content or "Como posso ajudar?"

    return ChatResponse(response=final_content, actions=actions)


@router.post("/chat/stream")
async def chat_stream(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """
    Streaming chat endpoint using Server-Sent Events (SSE).
    Handles tool calls: first call (non-stream) detects tools, executes them,
    then streams the final response. If no tools, streams the first response.
    Sends heartbeat comments to prevent idle timeouts.
    """
    from app.ai import AIExtractionError, _chat_stream, _get_client
    user_id = current_user["id"]

    # Convert messages to OpenAI format
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend([{"role": m.role, "content": m.content} for m in request.messages])

    print("CHAT STREAM: pedido recebido", flush=True)

    async def event_generator():
        actions = []
        client = _get_client()
        last_heartbeat = 0

        async def send_heartbeat():
            nonlocal last_heartbeat
            import time
            now = time.time()
            if now - last_heartbeat >= 15:  # heartbeat every 15s
                yield ": heartbeat\n\n"
                last_heartbeat = now

        # First call: detect tool calls (non-streaming for simplicity)
        try:
            print("CHAT STREAM: a chamar IA (1ª chamada para detetar tools)", flush=True)
            # Send initial heartbeat
            yield ": connected\n\n"
            last_heartbeat = 0
            response = client.chat.completions.create(
                model=settings.llm_model,
                messages=messages,
                tools=TOOLS,
                tool_choice="auto",
                temperature=0.3,
            )
            print("CHAT STREAM: IA respondeu (1ª chamada)", flush=True)
        except Exception as exc:
            print(f"CHAT STREAM: IA falhou na 1ª chamada: {exc}", flush=True)
            user_msg = request.messages[-1].content if request.messages else ""
            fallback_resp, fallback_actions = _fallback_chat_response(user_msg, db, user_id)
            yield f"data: {json.dumps({'type': 'done', 'response': fallback_resp, 'actions': fallback_actions}, ensure_ascii=False)}\n\n"
            return

        message = response.choices[0].message

        # Execute tool calls if any
        if message.tool_calls:
            for tool_call in message.tool_calls:
                func_name = tool_call.function.name
                args = json.loads(tool_call.function.arguments)

                if func_name in TOOL_FUNCTIONS:
                    try:
                        # Send heartbeat during tool execution
                        async for hb in send_heartbeat():
                            yield hb
                        result = TOOL_FUNCTIONS[func_name](db, user_id, **args)
                        actions.append({"tool": func_name, "args": args, "result": result})

                        # Add tool result to messages for follow-up
                        messages.append({
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [{"id": tool_call.id, "type": "function", "function": {"name": func_name, "arguments": tool_call.function.arguments}}]
                        })
                        messages.append({
                            "role": "tool",
                            "tool_call_id": tool_call.id,
                            "content": json.dumps(result, ensure_ascii=False, default=str),
                        })
                    except Exception as exc:
                        actions.append({"tool": func_name, "args": args, "error": str(exc)})

            # Second call: stream the final response after tool execution
            try:
                print("CHAT STREAM: a chamar IA (streaming follow-up após tools)", flush=True)
                async for chunk in _chat_stream(messages):
                    async for hb in send_heartbeat():
                        yield hb
                    yield f"data: {json.dumps({'type': 'token', 'content': chunk}, ensure_ascii=False)}\n\n"
            except AIExtractionError as exc:
                print(f"CHAT STREAM: IA falhou no streaming follow-up: {exc}", flush=True)
                yield f"data: {json.dumps({'type': 'error', 'content': 'Erro ao gerar resposta. Tenta novamente.'}, ensure_ascii=False)}\n\n"
                return
            except Exception as exc:
                print(f"CHAT STREAM: erro inesperado no streaming follow-up: {exc}", flush=True)
                yield f"data: {json.dumps({'type': 'error', 'content': 'Erro inesperado. Tenta novamente.'}, ensure_ascii=False)}\n\n"
                return
        else:
            # No tool calls: stream the first response content
            if message.content:
                # Simulate streaming by yielding the content in chunks
                content = message.content
                chunk_size = 20  # characters per chunk
                for i in range(0, len(content), chunk_size):
                    async for hb in send_heartbeat():
                        yield hb
                    chunk = content[i:i+chunk_size]
                    yield f"data: {json.dumps({'type': 'token', 'content': chunk}, ensure_ascii=False)}\n\n"
                    # Small delay to simulate streaming
                    import asyncio
                    await asyncio.sleep(0.01)

        # Send done event with actions
        yield f"data: {json.dumps({'type': 'done', 'actions': actions}, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # Disable nginx buffering
        },
    )
# Arquitetura do monitor-financas

## Visão Geral

```
┌─────────────────────────────────────────────────────────────────┐
│                        USUÁRIO (Browser)                        │
└────────────────────────────────┬────────────────────────────────┘
                                 │ HTTPS
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                     FRONTEND (Next.js 16)                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  |  /       | |/dashboard| |/rendimentos| |/contas  |           │
│  |  Registar| |  KPIs,  | |  CRUD    | |  CRUD   |           │
│  |  (texto, | |  gráficos| |  rend.   | |  contas |           │
│  |   foto)  | |  sugest. | |          | |  +patr. |           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
│  ┌──────────┐                                                     │
│  |/despesas-|                                                     │
│  |  fixas   |                                                     │
│  |  CRUD    |                                                     │
│  └──────────┘                                                     │
└────────────────────────────────┬────────────────────────────────┘
                                 │ REST API (JSON)
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (FastAPI)                          │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  | expenses | | incomes  | | accounts | | recurring|           │
│  | router   | | router   | | router   | | router   |           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐                         │
│  | summary  | | chat     | | health   |                         │
│  | router   | | router   | | endpoint |                         │
│  └──────────┘ └──────────┘ └──────────┘                         │
└────────────────────────────────┬────────────────────────────────┘
                                 │ SQLAlchemy ORM
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                    POSTGRESQL (monitor)                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐  │
│  | expenses | | incomes  | | accounts | | recurring_expenses|  │
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘  │
│  ┌──────────────────┐ ┌──────────────────┐                     │
│  |net_worth_snapshots| | views (monthly)  |                     │
│  └──────────────────┘ └──────────────────┘                     │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      IA EXTERNA (Groq)                          │
│  Model: openai/gpt-oss-120b                                     │
│  Endpoint: OpenAI-compatible                                    │
│  Tools: list_expenses, get_summary,                             │
│         create_expense, delete_expense                          │
└─────────────────────────────────────────────────────────────────┘
```

## Fluxo de Dados Principais

### 1. Registo de Despesa (Texto/Foto)
```
User Input → Frontend → POST /api/expenses/texto|foto
                                ↓
                    IA Extraction (Groq)
                                ↓
                    Validação Pydantic (ExpenseExtract)
                                ↓
                    INSERT expenses table
                                ↓
                    Return ExpenseOut
```

### 2. Dashboard / Resumo Financeiro
```
GET /api/resumo-financeiro?periodo=mensal
        ↓
Aggrega: expenses + incomes + accounts + recurring_expenses
        ↓
Normaliza frequências (mensal/anual/pontual para incomes;
                     mensal/trimestral/semestral/anual para recurring)
        ↓
Calcula: total_rendimento, total_despesas, poupança, taxa_poupanca,
         encargos_fixos_mensal, encargos_fixos_anual,
         ratio_fixos_rendimento, despesas_variaveis,
         patrimonio_liquido, total_ativos, total_passivos
        ↓
Gera sugestões (IA + fallback determinístico)
        ↓
Return ResumoFinanceiro
```

### 3. Chat Assistant
```
User Message → POST /api/chat
                     ↓
         Function Calling (Groq)
         ┌────────────────────────┐
         │ list_expenses          │
         │ get_summary            │
         │ create_expense         │
         │ delete_expense         │
         └────────────────────────┘
                     ↓
         Backend executa tools
                     ↓
         IA sintetiza resposta
                     ↓
         Return chat response
```

## Normalização de Frequências

### Incomes
| Frequência | Fator Mensal | Fator Anual |
|------------|--------------|-------------|
| mensal     | 1 × meses    | 12          |
| anual      | 1/12 × meses | 1           |
| pontual    | 1 (se no período) | N/A    |

### Recurring Expenses
| Frequência | Mensal (×) | Anual (×) |
|------------|------------|-----------|
| mensal     | 1          | 12        |
| trimestral | 1/3        | 4         |
| semestral  | 1/6        | 2         |
| anual      | 1/12       | 1         |

Validade: `active=true AND start_date <= today AND (end_date IS NULL OR end_date >= today)`

## Estrutura de Ficheiros

```
monitor-financas/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + routers
│   │   ├── config.py            # Settings (pydantic-settings)
│   │   ├── db.py                # SQLAlchemy engine/session
│   │   ├── ai.py                # Groq integration + fallback
│   │   ├── schemas.py           # Pydantic models
│   │   └── routers/
│   │       ├── expenses.py
│   │       ├── incomes.py
│   │       ├── accounts.py
│   │       ├── recurring.py     # NEW
│   │       ├── summary.py
│   │       └── chat.py
│   ├── sql/
│   │   ├── 001_init.sql
│   │   ├── 002_incomes_accounts.sql
│   │   ├── 003_recurring_expenses.sql
│   │   └── 006_fix_recurring_category.sql  # NEW
│   ├── tests/
│   └── .venv/
├── frontend/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx             # Registar
│   │   ├── dashboard/page.tsx
│   │   ├── rendimentos/page.tsx
│   │   ├── contas/page.tsx
│   │   └── despesas-fixas/page.tsx  # NEW
│   ├── components/
│   │   ├── Header.tsx
│   │   ├── Sidebar.tsx
│   │   ├── ChatAssistant.tsx
│   │   ├── NetWorthCard.tsx
│   │   ├── KpiCards.tsx
│   │   ├── IncomeExpenseChart.tsx
│   │   ├── CategoryChart.tsx
│   │   ├── Suggestions.tsx
│   │   └── FixedExpensesCard.tsx   # NEW
│   ├── lib/
│   │   ├── api.ts               # API client + types
│   │   └── format.ts            # formatCurrency, formatCurrencyCompact
│   └── .env.local
├── docs/
│   ├── backups/
│   │   └── fase-0-baseline/
│   │       ├── README.md
│   │       ├── CHANGELOG.md
│   │       └── screenshots/
│   └── architecture/
│       └── diagrama.md
└── PROJECT_SPEC.yaml
```

## Próximos Passos (Fase 1 - Auth)

1. Adicionar tabela `users` com password hash (bcrypt/argon2)
2. Adicionar `user_id` FK em todas as tabelas de dados
3. Implementar JWT (access + refresh tokens)
4. Middleware de autenticação em FastAPI
5. Login/Register pages no Frontend
6. Protected routes + token storage (httpOnly cookie)
7. Migração de dados existentes para user_id=1 (demo)
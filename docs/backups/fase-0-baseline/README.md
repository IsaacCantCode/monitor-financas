# Fase 0 — Baseline

Estado do projeto antes de iniciar a adaptação formal ao enunciado
"Smart Personal Finance Monitor" (Engenharia de Software II).

## Inventário do que já existe

### Backend (FastAPI)
- POST   /api/expenses/texto
- POST   /api/expenses/foto
- POST   /api/expenses/extrato
- GET    /api/expenses
- DELETE /api/expenses/{id}
- POST   /api/incomes
- GET    /api/incomes
- PUT    /api/incomes/{id}
- DELETE /api/incomes/{id}
- POST   /api/accounts
- GET    /api/accounts
- PUT    /api/accounts/{id}
- DELETE /api/accounts/{id}
- GET    /api/accounts/summary
- POST   /api/recurring
- GET    /api/recurring
- GET    /api/recurring/summary
- GET    /api/recurring/{id}
- PUT    /api/recurring/{id}
- DELETE /api/recurring/{id}
- GET    /api/resumo
- GET    /api/resumo-financeiro
- GET    /api/resumo-historico
- POST   /api/chat
- GET    /api/health

### Frontend (Next.js)
- /               Registar (texto, foto, extrato)
- /dashboard      KPIs, gráficos, sugestões, património, despesas fixas
- /rendimentos    CRUD de rendimentos
- /contas         CRUD de contas + património líquido
- /despesas-fixas CRUD de despesas recorrentes

### Base de Dados
- expenses
- incomes
- accounts
- net_worth_snapshots
- recurring_expenses
- Views: v_monthly_summary, v_monthly_income
- Trigger: update_updated_at_column

### IA
- Provider: Groq (openai/gpt-oss-120b)
- Tools: list_expenses, get_summary, create_expense, delete_expense
- Fallback determinístico implementado

## O que falta (para MVP do enunciado)

- Autenticação JWT + multi-user
- Editar despesas via UI (PUT /api/expenses/{id})
- Tabela de despesas no dashboard com filtros
- Step de revisão antes de gravar
- Deteção de duplicados
- Deploy (Vercel + Render + Supabase)

## Decisões técnicas herdadas

- SDK `openai` como cliente genérico OpenAI-compatible
- Fallback determinístico no chat
- Tema light forçado
- PostgreSQL local (Homebrew) sem password (peer auth)
- Sem auth (a implementar na Fase 1)
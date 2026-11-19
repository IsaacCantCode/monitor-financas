# Changelog — Fase 3: UI de Gestão de Transações

**Versão:** 1.1.0  
**Data:** 2026-11-19  
**Commit:** `fase-3-transactions-ui` tag

---

## Added

### Backend

#### Router Expenses (`app/routers/expenses.py`)
- `PUT /api/expenses/{id}` — Atualização parcial de despesa
  - Body: `ExpenseUpdate` (merchant, amount, expense_date, category — todos opcionais)
  - Validação: amount > 0, categoria válida
  - Segurança: `WHERE id = :id AND user_id = :uid` — 404 se não encontrado ou outro user
  - Retorna `ExpenseOut` atualizado

- `GET /api/expenses` — Filtros adicionados
  - `categoria` (string) — filtro exato
  - `periodo` (semanal|mensal|bimestral|trimestral|semestral|anual|todo) — filtro por data via `PERIOD_MAP`
  - `search` (string) — `ILIKE %search%` no merchant (case-insensitive)
  - `source` (string) — filtro por fonte (foto/texto/chat/extrato)
  - `limite` (int, 1-200, default 50)
  - `offset` (int, default 0) — paginação
  - Ordenação: `expense_date DESC, created_at DESC`

#### Schemas (`app/schemas.py`)
- `ExpenseUpdate` — campos opcionais com validação Pydantic
- `ExpenseOut` — adicionado campo `raw_input: str | null`

#### Testes (`tests/test_expenses_crud.py` — 10 testes)
| Teste | Valida |
|-------|--------|
| `test_put_expense_updates_fields` | PUT atualiza merchant + amount → 200 |
| `test_put_expense_partial_update` | PUT só amount não altera merchant |
| `test_put_expense_not_found` | ID inexistente → 404 |
| `test_put_expense_other_user_forbidden` | User B edita A → 404 |
| `test_get_expenses_filter_by_category` | `?categoria=X` filtra |
| `test_get_expenses_filter_by_search` | `?search=term` ILIKE merchant |
| `test_get_expenses_filter_by_periodo` | `?periodo=mensal` filtra por data |
| `test_get_expenses_pagination` | `limite=1&offset=0` vs `offset=1` |
| `test_put_expense_invalid_amount` | amount ≤ 0 → 422 |
| `test_put_expense_invalid_category` | categoria inválida → 422 |

### Frontend

#### Dependências
- `sonner` — toasts

#### Componentes Novos

| Ficheiro | Descrição |
|----------|-----------|
| `components/ExpenseTable.tsx` | Tabela desktop + cards mobile. Skeleton loading. Estado vazio. Badges coloridos por categoria. Botões editar/apagar com aria-labels. |
| `components/ExpenseFilters.tsx` | Pesquisa (debounce 300ms), select categoria (7), select período (7), botão limpar. Combinação AND. |
| `components/EditExpenseModal.tsx` | Modal com form pré-preenchido. Validação client-side. Focus trap, ESC, overlay click, body scroll lock. |
| `components/DeleteExpenseDialog.tsx` | Diálogo confirmação com detalhes. Botão vermelho. Focus trap, ESC, overlay click, body scroll lock. |

#### Providers (`app/Providers.tsx`)
- `<Toaster richColors position="top-right" />` apenas em rotas autenticadas

#### Dashboard (`app/dashboard/page.tsx`)
- Estado: `expenses`, `loadingExpenses`, `expenseFilters`, `expenseToEdit`, `expenseToDelete`
- `carregarDespesas()` com `expenseFilters` → refetch automático em mudança
- Layout: KPIs → Gráfico barras → Gráfico categorias → **Despesas (filtros + tabela)** → Sugestões
- Handlers:
  - `handleEdit` → `editarDespesa` + toast + refetch dashboard + despesas
  - `handleDelete` → `apagarDespesa` + toast + refetch dashboard + despesas
- Botão "Carregar mais" (offset += limite)
- Toasts: success/error

#### API Layer (`lib/api.ts`)
- `Expense` — adicionado `raw_input: string | null`
- `ExpenseFilters` interface
- `listarDespesas(filtros)` — query params dinâmicos
- `editarDespesa(id, dados)` — PUT com campos parciais
- `apagarDespesa(id)` — DELETE

---

## Changed

- `backend/app/routers/expenses.py` — Extended GET, added PUT, DELETE
- `backend/app/schemas.py` — Added `ExpenseUpdate`, `raw_input` to `ExpenseOut`
- `frontend/app/Providers.tsx` — Added Toaster
- `frontend/app/dashboard/page.tsx` — Complete rewrite with expenses section
- `frontend/lib/api.ts` — Added filter types and CRUD functions

---

## Fixed

- **Isolamento multi-user** — PUT/DELETE filtram por `user_id` (404 se outro user)
- **Busca case-insensitive** — `ILIKE` no PostgreSQL
- **Paginação** — `offset`/`limite` funcionando
- **Debounce pesquisa** — 300ms evita chamadas excessivas
- **Focus trap modais** — Acessibilidade melhorada
- **Body scroll lock** — Previne scroll duplo em modais abertos

---

## Test Results

```
backend/tests/test_ai.py ........ 6 passed
backend/tests/test_auth.py ........ 11 passed
backend/tests/test_isolation.py ... 4 passed
backend/tests/test_routes.py ...... 7 passed
backend/tests/test_expenses_crud.py .. 10 passed
===== 38 passed in ~3s =====
```

```
frontend: npm run build
✓ Compiled successfully
✓ TypeScript passed
✓ Generating static pages (10/10)
Route (app): /, /login, /register, /dashboard, /rendimentos, /contas, /despesas-fixas
```

---

## Files Modified/Created

### Backend (5 ficheiros)
```
backend/
├── app/
│   ├── routers/
│   │   └── expenses.py      # PUT, extended GET, DELETE
│   └── schemas.py           # ExpenseUpdate, raw_input
└── tests/
    ├── test_expenses_crud.py    [NEW - 10 testes]
    └── conftest.py              # unchanged
```

### Frontend (8 ficheiros)
```
frontend/
├── package.json              # + sonner
├── app/
│   ├── dashboard/page.tsx    # rewritten with expenses CRUD
│   └── Providers.tsx         # + Toaster
├── components/
│   ├── ExpenseTable.tsx      [NEW]
│   ├── ExpenseFilters.tsx    [NEW]
│   ├── EditExpenseModal.tsx  [NEW]
│   └── DeleteExpenseDialog.tsx [NEW]
└── lib/
    └── api.ts                # + listarDespesas(filtros), editarDespesa, apagarDespesa
```

---

## Migration Notes

### Backend
```bash
# Nenhuma migração BD necessária (usa tabelas existentes)
# Apenas restart do servidor
```

### Frontend
```bash
cd frontend
npm install sonner
npm run build
npm run dev
```

---

## Rollback Plan

```bash
git checkout main~1  # antes da tag fase-3-transactions-ui
# OU
git tag -d fase-3-transactions-ui
git push origin --delete fase-3-transactions-ui
```

---

## Screenshots (ver `screenshots/`)

- Dashboard com tabela de despesas (desktop)
- Dashboard com cards de despesas (mobile)
- Modal de edição aberto
- Diálogo de confirmação de apagar
- Filtros ativos (categoria + período + pesquisa)
- Toast de sucesso ao editar/apagar
# Fase 3 — UI de Gestão de Transações

**Data:** 2026-11-19  
**Status:** ✅ Completo  
**Branch:** `main`  
**Tag:** `fase-3-transactions-ui`

---

## Resumo

Implementação completa de CRUD de despesas no frontend com tabela responsiva, filtros combinados, edição via modal, eliminação com confirmação e toasts de feedback.

---

## Backend (FastAPI)

### Novos endpoints em `app/routers/expenses.py`

| Endpoint | Descrição |
|----------|-----------|
| `PUT /api/expenses/{id}` | Atualiza campos parciais (merchant, amount, expense_date, category). Filtra por `user_id` — 404 se não existir ou pertencer a outro user. |
| `GET /api/expenses` (estendido) | Filtros: `categoria`, `periodo`, `search` (ILIKE merchant), `source`, `limite`, `offset`. Paginação via `offset`/`limite`. |

### Schema novo
- `ExpenseUpdate` em `app/schemas.py` — todos os campos opcionais, validação de categoria e amount > 0.

### Testes (10 novos em `tests/test_expenses_crud.py`)
- `test_put_expense_updates_fields`
- `test_put_expense_partial_update`
- `test_put_expense_not_found`
- `test_put_expense_other_user_forbidden` (404)
- `test_get_expenses_filter_by_category`
- `test_get_expenses_filter_by_search` (case-insensitive)
- `test_get_expenses_filter_by_periodo`
- `test_get_expenses_pagination`
- `test_put_expense_invalid_amount` (422)
- `test_put_expense_invalid_category` (422)

**Total testes: 38 (28 Fase 1 + 10 Fase 3)**

---

## Frontend (Next.js 16 + TypeScript + Tailwind + sonner)

### Dependências novas
- `sonner` — toasts elegantes

### Componentes novos

| Ficheiro | Descrição |
|----------|-----------|
| `components/ExpenseTable.tsx` | Tabela desktop + cards mobile. Colunas: Data, Merchant, Categoria (badge colorido), Valor, Ações (editar/apagar). Skeleton loading. Estado vazio com CTA. |
| `components/ExpenseFilters.tsx` | Pesquisa merchant (debounce 300ms), select categoria (7 opções), select período (7 opções), botão "Limpar filtros". |
| `components/EditExpenseModal.tsx` | Modal com form pré-preenchido (merchant, amount, date, category). Validação client-side. Focus trap, ESC para fechar, overlay click para fechar, body scroll lock. |
| `components/DeleteExpenseDialog.tsx` | Diálogo de confirmação com detalhes da despesa. Botão vermelho "Apagar", loading state. Focus trap, ESC, overlay, body scroll lock. |

### Integração no Dashboard (`app/dashboard/page.tsx`)

- Estado: `expenses`, `loadingExpenses`, `expenseFilters`, `expenseToEdit`, `expenseToDelete`
- Efeito: refetch automático quando filtros mudam
- Layout: KPIs → Gráfico barras → Gráfico categorias → **Despesas (tabela + filtros)** → Sugestões
- Pagination: botão "Carregar mais" (offset += 50)
- Toasts: sucesso/erro em editar/apagar via `sonner`

### Toaster
- Adicionado em `app/Providers.tsx` (apenas rotas autenticadas)
- `position="top-right"`, `richColors`

---

## Funcionalidades

### Tabela de Despesas
- **Desktop**: Tabela completa com ordenação por data decrescente
- **Mobile**: Cards empilhados responsivos (sem overflow horizontal)
- **Badge categoria**: Cores por categoria (Alimentação=laranja, Transporte=azul, Saúde=vermelho, etc.)
- **Ações por linha**: Editar (lápis), Apagar (lixo) — aria-labels acessíveis
- **Touch targets**: ≥44×44px em mobile

### Filtros Combinados
- **Pesquisa**: Debounce 300ms, ILIKE case-insensitive no merchant
- **Categoria**: Select com 7 categorias + "Todas"
- **Período**: Select com 7 opções (semanal → todo histórico)
- **Combinação**: Todos os filtros aplicam simultaneamente (AND)
- **Limpar**: Botão aparece só quando há filtros ativos

### Editar Despesa
- Modal centralizado com overlay
- Form pré-preenchido com dados atuais
- Validação: merchant obrigatório, amount > 0, categoria válida
- Botão "Guardar" com loading state
- Fecha em ESC, click no overlay, ou "Cancelar"
- Focus automático no primeiro campo

### Apagar Despesa
- Diálogo de confirmação com detalhes (merchant, data, categoria, valor)
- Botão "Apagar" vermelho com loading
- Não fecha se erro (mostra toast de erro)
- Fecha em ESC, click no overlay, ou "Cancelar"

### Feedback Visual
- `toast.success("Despesa atualizada")`
- `toast.success("Despesa apagada")`
- `toast.error("Erro ao atualizar. Tenta novamente.")`
- `toast.error("Erro ao apagar. Tenta novamente.")`

---

## Segurança & Isolamento

- Backend: `WHERE user_id = :uid` em **todos** os endpoints (GET, PUT, DELETE)
- PUT/DELETE devolvem 404 se despesa não pertence ao user (não expõe existência)
- Frontend: modais só abrem para despesas do próprio user (estado local filtrado)

---

## Testes

```bash
# Backend
cd backend && source .venv/bin/activate && PYTHONPATH=. pytest tests/ -v
# 38 passed

# Frontend
cd frontend && npm run build
# ✓ Compiled successfully
```

---

## Como Testar Manualmente

1. Login → Dashboard
2. Ver tabela de despesas (últimas 50)
3. Filtrar por categoria / período / pesquisa
4. Clicar editar → modal abre → alterar → "Guardar" → toast + tabela atualiza + KPIs atualizam
5. Clicar apagar → diálogo confirma → "Apagar" → toast + linha remove + KPIs atualizam
6. Testar mobile: redimensionar janela < 768px → cards empilhados
7. Testar isolamento: 2 browsers/users → cada um só vê as suas despesas

---

## Próximos Passos (Futuro)

- Edição de rendimentos/contas
- Ordenação por colunas (click no header)
- Export CSV
- Filtro por source (foto/texto/chat/extrato)
- Drag-and-drop para reordenar
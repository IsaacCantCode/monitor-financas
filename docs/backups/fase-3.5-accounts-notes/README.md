# Fase 3.5 Backup - Contas associadas a transações + Notas

**Data**: 2026-11-19
**Commit**: (a ser preenchido após commit)

## Resumo das Alterações

Esta fase implementa a associação de contas a transações (despesas e rendimentos) e o cálculo de saldo derivado por conta. O princípio fundamental é: **saldo é derivado, nunca editado manualmente**.

### Fórmula do Saldo Derivado
```
saldo_atual = balance_inicial + SUM(rendimentos) - SUM(despesas)
```

Onde apenas transações com `account_id` preenchido afetam o saldo da conta.

---

## 1. Base de Dados (Migração 009)

### Tabela `accounts`
- `balance` → renomeado para `balance_inicial` (saldo inicial/manual)
- Novo campo calculado: `saldo_atual` (não armazenado, calculado em query)

### Tabela `expenses`
- Novo campo: `account_id` (UUID, FK → accounts.id, ON DELETE SET NULL)
- Novo campo: `notes` (TEXT, opcional)
- Novo índice: `idx_expenses_user_account` (user_id, account_id)

### Tabela `incomes`
- Novo campo: `account_id` (UUID, FK → accounts.id, ON DELETE SET NULL)
- Novo índice: `idx_incomes_user_account` (user_id, account_id)

### Comportamento ON DELETE SET NULL
Quando uma conta é apagada:
- As despesas/rendimentos associados **não são apagados**
- O `account_id` dessas transações torna-se `NULL` (passam a ser "dinheiro")
- O histórico é preservado

---

## 2. Backend

### Schemas (`app/schemas.py`)
- `AccountBase` / `AccountOut`: `balance` → `balance_inicial`, adicionado `saldo_atual`
- `ExpenseOut` / `ExpenseUpdate`: adicionado `account_id`, `notes`
- `IncomeBase` / `IncomeOut` / `IncomeCreate`: adicionado `account_id`
- Novos: `AccountSummaryItem`, `AccountSummary`

### Routers

#### `accounts.py`
- `POST /accounts` / `PUT /accounts/{id}`: usam `balance_inicial`
- `GET /accounts`: retorna lista com `saldo_atual` calculado (JOINs com subqueries)
- `GET /accounts/summary`: retorna `AccountSummary` com totais globais
- `POST /accounts/snapshot`: usa saldos derivados

#### `expenses.py`
- `POST /texto`: aceita `account_id` e `notes` no payload `TextExpenseIn`
- Validação: `account_id` deve pertencer ao user autenticado (400 se inválido)
- `PUT /expenses/{id}`: permite atualizar `account_id` e `notes`
- `GET /expenses`: filtro `account_id` opcional

#### `incomes.py`
- `POST /incomes` / `PUT /incomes/{id}`: aceita e valida `account_id`
- `GET /incomes`: retorna `account_id` na lista

---

## 3. Frontend

### Tipos (`lib/api.ts`)
- `Account`: `balance_inicial`, `saldo_atual` (em vez de `balance`)
- `Expense`: `account_id`, `notes`
- `Income`: `account_id`
- `ExpenseFilters`: `account_id`
- `AccountSummaryItem`, `AccountSummary`

### Componentes
- **AccountSelector** (novo): dropdown reutilizável com opção "💵 Dinheiro (sem conta)" + lista de contas mostrando `saldo_atual`
- **ExpenseForm**: modo "Manual" com AccountSelector, campo notes, categoria, data, valor
- **EditExpenseModal**: AccountSelector, textarea notes, pré-preenche `account_id`/`notes`
- **ExpenseTable**: coluna conta (hidden no mobile), ícone notes com tooltip

### Páginas
- **Dashboard**: carrega contas, passa para ExpenseTable
- **Contas**: mostra `balance_inicial` e `saldo_atual`; formulário edita apenas `balance_inicial`; texto explicativo
- **Rendimentos**: AccountSelector no formulário, mostra conta na tabela/mobile cards

---

## 4. Testes

### Novos ficheiros
- `tests/test_accounts_derived.py` (13 testes):
  - Derived balance: despesa debita, rendimento credita, sem conta não afeta
  - Summary: cálculos corretos com múltiplas transações
  - PUT balance_inicial recalcula saldo_atual
  - DELETE conta → SET NULL nas transações
  - Notas: persistência, update, nullable
  - Isolamento: user não usa conta de outro, summary isolado

- `tests/test_incomes_account.py` (6 testes):
  - CRUD com account_id
  - Validação de conta inválida
  - Update e remoção de account_id

### Testes existentes estendidos
- `tests/test_expenses_crud.py`: 4 novos testes para `account_id` filter, PUT com account_id/notes

---

## 5. Como Testar Manualmente

```bash
# 1. Iniciar PostgreSQL
brew services start postgresql@14

# 2. Aplicar migração (se necessário)
psql -d monitor -f backend/sql/009_accounts_derived_balance.sql

# 3. Rodar testes backend
cd backend && source .venv/bin/activate && python -m pytest tests/test_accounts_derived.py tests/test_incomes_account.py -v

# 4. Build frontend
cd frontend && npm run build

# 5. Teste manual via UI:
# - Criar conta "Teste" com balance_inicial = 1000
# - Criar despesa "Almoço 100€" ligada à conta
# - Verificar: saldo_atual = 900
# - Criar rendimento "Salário 500€" ligado à conta
# - Verificar: saldo_atual = 1400
# - Tentar usar conta de outro user → 400
# - Apagar conta → despesa fica com account_id = NULL
```

---

## 6. Rollback

Em caso de problemas, executar:
```bash
psql -d monitor -f backend/sql/009_accounts_derived_balance.rollback.sql
```

O rollback:
- Renomeia `balance_inicial` → `balance`
- Remove `account_id` e `notes` de `expenses`
- Remove `account_id` de `incomes`
- Remove índices criados
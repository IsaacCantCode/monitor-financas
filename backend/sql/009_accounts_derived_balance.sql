-- =============================================================================
-- MIGRAÇÃO 009: Saldo derivado por conta + account_id em transações + notes
-- Fase 3.5 - Contas associadas a transações + Notas
-- =============================================================================

-- PASSO 1: Renomear balance para balance_inicial na tabela accounts
ALTER TABLE accounts RENAME COLUMN balance TO balance_inicial;

-- PASSO 2: Adicionar account_id e notes em expenses
ALTER TABLE expenses ADD COLUMN account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN notes TEXT;
CREATE INDEX idx_expenses_user_account ON expenses(user_id, account_id);

-- PASSO 3: Adicionar account_id em incomes
ALTER TABLE incomes ADD COLUMN account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
CREATE INDEX idx_incomes_user_account ON incomes(user_id, account_id);

-- PASSO 4: Comentários para documentação
COMMENT ON COLUMN expenses.account_id IS 'NULL = dinheiro (cash), não debita conta';
COMMENT ON COLUMN incomes.account_id IS 'NULL = dinheiro (cash), não credita conta';
COMMENT ON COLUMN accounts.balance_inicial IS 'Saldo quando a conta foi criada. Saldo atual = balance_inicial + SUM(incomes) - SUM(expenses)';
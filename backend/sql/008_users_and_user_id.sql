-- =============================================================================
-- MIGRAÇÃO 008: Users table + user_id FK em todas as tabelas
-- Fase 1 - Auth JWT + Multi-user
-- =============================================================================

-- PASSO 1: Criar tabela users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_email ON users(email);

-- PASSO 2: Criar user legacy (dados existentes)
INSERT INTO users (id, email, password_hash)
VALUES (
    gen_random_uuid(),
    'legacy@monitor-financas.local',
    '$2b$12$PLACEHOLDER_NOT_A_REAL_HASH_DO_NOT_USE'
);

-- PASSO 3: Adicionar user_id às tabelas existentes
ALTER TABLE expenses ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE incomes ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE accounts ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE recurring_expenses ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE net_worth_snapshots ADD COLUMN user_id UUID REFERENCES users(id);

-- PASSO 4: Popular user_id com o user legacy
UPDATE expenses SET user_id = (SELECT id FROM users WHERE email = 'legacy@monitor-financas.local');
UPDATE incomes SET user_id = (SELECT id FROM users WHERE email = 'legacy@monitor-financas.local');
UPDATE accounts SET user_id = (SELECT id FROM users WHERE email = 'legacy@monitor-financas.local');
UPDATE recurring_expenses SET user_id = (SELECT id FROM users WHERE email = 'legacy@monitor-financas.local');
UPDATE net_worth_snapshots SET user_id = (SELECT id FROM users WHERE email = 'legacy@monitor-financas.local');

-- PASSO 5: Tornar user_id NOT NULL
ALTER TABLE expenses ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE incomes ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE accounts ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE recurring_expenses ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE net_worth_snapshots ALTER COLUMN user_id SET NOT NULL;

-- PASSO 6: Recriar índices compostos (user_id + coluna)
DROP INDEX IF EXISTS idx_expenses_date;
DROP INDEX IF EXISTS idx_expenses_category;
DROP INDEX IF EXISTS idx_expenses_source;
DROP INDEX IF EXISTS idx_incomes_date;
DROP INDEX IF EXISTS idx_incomes_category;
DROP INDEX IF EXISTS idx_recurring_active;
DROP INDEX IF EXISTS idx_recurring_frequency;
DROP INDEX IF EXISTS idx_recurring_category;
DROP INDEX IF EXISTS idx_snapshots_date;

CREATE INDEX idx_expenses_user_date ON expenses(user_id, expense_date DESC);
CREATE INDEX idx_expenses_user_category ON expenses(user_id, category);
CREATE INDEX idx_expenses_user_source ON expenses(user_id, source);
CREATE INDEX idx_incomes_user_date ON incomes(user_id, income_date DESC);
CREATE INDEX idx_incomes_user_category ON incomes(user_id, category);
CREATE INDEX idx_accounts_user_type ON accounts(user_id, type);
CREATE INDEX idx_recurring_user_active ON recurring_expenses(user_id, active) WHERE active = TRUE;
CREATE INDEX idx_recurring_user_frequency ON recurring_expenses(user_id, frequency);
CREATE INDEX idx_recurring_user_category ON recurring_expenses(user_id, category);
CREATE INDEX idx_snapshots_user_date ON net_worth_snapshots(user_id, snapshot_date DESC);

-- PASSO 7: Constraint única para snapshots por user+data
ALTER TABLE net_worth_snapshots DROP CONSTRAINT IF EXISTS net_worth_snapshots_snapshot_date_key;
ALTER TABLE net_worth_snapshots ADD CONSTRAINT net_worth_snapshots_user_date_unique UNIQUE (user_id, snapshot_date);
-- Migração: Adicionar tabelas de rendimentos, contas e snapshots de património
-- Executar: psql -d monitor -f backend/sql/002_incomes_accounts.sql

-- =============================================================================
-- TABELA: incomes (rendimentos/entradas)
-- =============================================================================
CREATE TABLE IF NOT EXISTS incomes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source VARCHAR(100) NOT NULL,
    amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
    frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('mensal','anual','pontual')),
    income_date DATE NOT NULL DEFAULT CURRENT_DATE,
    category VARCHAR(50) NOT NULL CHECK (category IN ('Salário','Freelance','Investimentos','Rendas','Outros')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incomes_date ON incomes (income_date DESC);
CREATE INDEX IF NOT EXISTS idx_incomes_category ON incomes (category);

-- =============================================================================
-- TABELA: accounts (contas/poupanças/investimentos/crédito)
-- =============================================================================
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('corrente','poupanca','investimento','credito')),
    balance DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
    is_asset BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounts_type ON accounts (type);

-- =============================================================================
-- TABELA: net_worth_snapshots (histórico de património líquido)
-- =============================================================================
CREATE TABLE IF NOT EXISTS net_worth_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    snapshot_date DATE NOT NULL,
    total_assets DECIMAL(12,2) NOT NULL,
    total_liabilities DECIMAL(12,2) NOT NULL,
    net_worth DECIMAL(12,2) GENERATED ALWAYS AS (total_assets - total_liabilities) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_snapshots_date ON net_worth_snapshots (snapshot_date DESC);

-- =============================================================================
-- VIEW: v_monthly_summary (resumo mensal agregado para facilitar queries)
-- =============================================================================
CREATE OR REPLACE VIEW v_monthly_summary AS
SELECT
    DATE_TRUNC('month', e.expense_date)::date AS month_start,
    SUM(e.amount) AS total_expenses
FROM expenses e
GROUP BY DATE_TRUNC('month', e.expense_date)
ORDER BY month_start DESC;

-- =============================================================================
-- VIEW: v_monthly_income (rendimento mensal agregado)
-- =============================================================================
CREATE OR REPLACE VIEW v_monthly_income AS
SELECT
    DATE_TRUNC('month', i.income_date)::date AS month_start,
    SUM(i.amount) AS total_income
FROM incomes i
GROUP BY DATE_TRUNC('month', i.income_date)
ORDER BY month_start DESC;
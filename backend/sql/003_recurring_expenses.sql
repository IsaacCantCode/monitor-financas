-- Migration: Add recurring_expenses table for fixed/recurring expenses
-- Date: 2026-11-17

CREATE TABLE IF NOT EXISTS recurring_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant VARCHAR(200) NOT NULL,
    amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    currency CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
    category VARCHAR(50) NOT NULL CHECK (category IN ('Alimentação','Transporte','Lazer','Saúde','Compras','Outros')),
    frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('mensal','trimestral','semestral','anual')),
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    end_date DATE NULL,
    notes TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recurring_active ON recurring_expenses (active) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_recurring_frequency ON recurring_expenses (frequency);
CREATE INDEX IF NOT EXISTS idx_recurring_category ON recurring_expenses (category);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_recurring_expenses_updated_at ON recurring_expenses;
CREATE TRIGGER update_recurring_expenses_updated_at
    BEFORE UPDATE ON recurring_expenses
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
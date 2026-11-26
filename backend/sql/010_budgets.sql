-- US-19: Orçamentos mensais por categoria
CREATE TABLE budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL CHECK (category IN (
        'Alimentação','Transporte','Saúde','Lazer','Casa','Compras','Outros'
    )),
    amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    period VARCHAR(20) NOT NULL DEFAULT 'mensal' CHECK (period IN ('mensal','trimestral','anual')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, category, period)
);
CREATE INDEX idx_budgets_user ON budgets(user_id);
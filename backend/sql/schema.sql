-- gen_random_uuid() é nativo no PostgreSQL 13+ (Supabase e docker-compose)
CREATE TABLE IF NOT EXISTS expenses (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant     text NOT NULL,
    amount       numeric(10,2) NOT NULL CHECK (amount >= 0),
    currency     text NOT NULL DEFAULT 'EUR',
    expense_date date NOT NULL,
    category     text NOT NULL,
    source       text CHECK (source IN ('foto', 'texto')),
    raw_input    text,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses (category);

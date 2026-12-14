-- Add month column to budgets table (derived from period)
ALTER TABLE budgets ADD COLUMN month DATE;

-- Populate month from period
UPDATE budgets SET month = 
    CASE period
        WHEN 'mensal' THEN DATE_TRUNC('month', created_at)::date
        WHEN 'trimestral' THEN 
            (DATE_TRUNC('quarter', created_at)::date)
        WHEN 'anual' THEN DATE_TRUNC('year', created_at)::date
        ELSE DATE_TRUNC('month', created_at)::date
    END;

-- Make month NOT NULL
ALTER TABLE budgets ALTER COLUMN month SET NOT NULL;

-- Add unique constraint on (user_id, category, month)
ALTER TABLE budgets DROP CONSTRAINT budgets_user_id_category_period_key;
ALTER TABLE budgets ADD CONSTRAINT budgets_user_id_category_month_key UNIQUE (user_id, category, month);

-- Add index on month
CREATE INDEX idx_budgets_month ON budgets(month);

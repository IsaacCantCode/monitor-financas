-- US-18: Alertas de limites de orçamento
CREATE TABLE spending_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    budget_id UUID NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
    threshold_pct INTEGER NOT NULL DEFAULT 80 CHECK (threshold_pct IN (80, 100)),
    is_active BOOLEAN DEFAULT TRUE,
    last_triggered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(budget_id, threshold_pct)
);
CREATE INDEX idx_alerts_user ON spending_alerts(user_id);
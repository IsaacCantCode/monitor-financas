-- =============================================================================
-- ROLLBACK 008: Users table + user_id FK
-- =============================================================================

ALTER TABLE expenses DROP COLUMN IF EXISTS user_id;
ALTER TABLE incomes DROP COLUMN IF EXISTS user_id;
ALTER TABLE accounts DROP COLUMN IF EXISTS user_id;
ALTER TABLE recurring_expenses DROP COLUMN IF EXISTS user_id;
ALTER TABLE net_worth_snapshots DROP COLUMN IF EXISTS user_id;
DROP TABLE IF EXISTS users;
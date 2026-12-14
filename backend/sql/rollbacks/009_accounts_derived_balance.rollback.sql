-- =============================================================================
-- ROLLBACK MIGRAÇÃO 009: Saldo derivado por conta + account_id em transações + notes
-- =============================================================================

ALTER TABLE expenses DROP COLUMN IF EXISTS account_id;
ALTER TABLE expenses DROP COLUMN IF EXISTS notes;
ALTER TABLE incomes DROP COLUMN IF EXISTS account_id;
DROP INDEX IF EXISTS idx_expenses_user_account;
DROP INDEX IF EXISTS idx_incomes_user_account;
ALTER TABLE accounts RENAME COLUMN balance_inicial TO balance;
-- Migration: Fix recurring_expenses category CHECK constraint to include 'Casa'
-- Date: 2026-11-19
-- Reason: Align with expenses table categories (7 categories including 'Casa')

ALTER TABLE recurring_expenses
  DROP CONSTRAINT IF EXISTS recurring_expenses_category_check;

ALTER TABLE recurring_expenses
  ADD CONSTRAINT recurring_expenses_category_check
  CHECK (category IN (
    'Alimentação','Transporte','Saúde','Lazer','Casa','Compras','Outros'
  ));
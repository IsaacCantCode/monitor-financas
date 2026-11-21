"use client";

import { useEffect, useRef, useState } from "react";
import { Expense, obterContas, Account } from "@/lib/api";
import AccountSelector from "./AccountSelector";

const CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"];

interface EditExpenseModalProps {
  expense: Expense | null;
  onClose: () => void;
  onSave: (id: string, dados: { merchant: string; amount: number; expense_date: string; category: string; account_id: string | null; notes: string | null }) => Promise<void>;
}

export default function EditExpenseModal({ expense, onClose, onSave }: EditExpenseModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [expense_date, setExpenseDate] = useState("");
  const [category, setCategory] = useState("");
  const [account_id, setAccountId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [contas, setContas] = useState<Account[]>([]);

  // Load accounts on mount
  useEffect(() => {
    obterContas().then(setContas).catch(() => {});
  }, []);

  // Preencher formulário quando expense muda
  useEffect(() => {
    if (expense) {
      setMerchant(expense.merchant);
      setAmount(String(expense.amount));
      setExpenseDate(expense.expense_date);
      setCategory(expense.category);
      setAccountId(expense.account_id);
      setNotes(expense.notes || "");
      setError("");
    }
  }, [expense]);

  // Focus trap e autofocus
  useEffect(() => {
    if (expense) {
      // Pequeno delay para garantir que o modal está renderizado
      setTimeout(() => {
        firstInputRef.current?.focus();
      }, 50);

      // Trap ESC key
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          onClose();
        }
      };
      document.addEventListener("keydown", handleKeyDown);
      return () => document.removeEventListener("keydown", handleKeyDown);
    }
  }, [expense, onClose]);

  // Prevenir scroll do body
  useEffect(() => {
    if (expense) {
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [expense]);

  if (!expense) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!merchant.trim()) {
      setError("O merchant é obrigatório");
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError("O valor deve ser maior que zero");
      return;
    }

    if (!category) {
      setError("A categoria é obrigatória");
      return;
    }

    setLoading(true);
    try {
      await onSave(expense.id, { merchant: merchant.trim(), amount: amountNum, expense_date, category, account_id, notes: notes.trim() || null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao guardar");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/50" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
      <div className="bg-[var(--color-elevated)] rounded-[var(--radius-xl)] shadow-[var(--shadow-xl)] max-w-md w-full" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-[var(--border-hairline)]">
          <h2 id="edit-modal-title" className="text-lg font-semibold text-[var(--color-text-primary)]">Editar despesa</h2>
          <button
            onClick={onClose}
            className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Fechar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="p-3 bg-[var(--color-negative-muted)] border border-[var(--color-negative)] rounded-[var(--radius-md)] text-[var(--color-negative)] text-sm" role="alert">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="merchant" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Merchant
            </label>
            <input
              ref={firstInputRef}
              id="merchant"
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
              placeholder="Ex: Starbucks"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Valor (€)
            </label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
              placeholder="0.00"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="expense_date" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Data
            </label>
            <input
              id="expense_date"
              type="date"
              value={expense_date}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Categoria
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
              required
              disabled={loading}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <AccountSelector
            contas={contas}
            value={account_id}
            onChange={setAccountId}
            label="Conta (opcional)"
            disabled={loading}
          />

          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
              Notas (opcional)
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Notas adicionais..."
              className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
              disabled={loading}
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)] transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-base)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] disabled:bg-[var(--color-accent-muted)] transition-colors"
            >
              {loading ? "A guardar..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
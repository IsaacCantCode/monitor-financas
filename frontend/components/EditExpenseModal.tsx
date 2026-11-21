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
  /* eslint-disable react-hooks/set-state-in-effect */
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
      <div className="glass-card shadow-[var(--shadow-xl)] max-w-md w-full" onClick={(e) => e.stopPropagation()} style={{borderRadius: '24px'}}>
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h2 id="edit-modal-title" className="text-lg font-semibold text-white">Editar despesa</h2>
          <button
            onClick={onClose}
            className="p-3 rounded-[var(--radius-md)] text-white/50 hover:text-white hover:bg-white/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Fechar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          {error && (
            <div className="glass-card p-3 border border-red-500/30 bg-red-500/5" role="alert">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="merchant" className="block text-sm font-medium text-white/60 mb-1">
              Merchant
            </label>
            <input
              ref={firstInputRef}
              id="merchant"
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="glass-input w-full px-4 py-3"
              placeholder="Ex: Starbucks"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-white/60 mb-1">
              Valor (€)
            </label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="glass-input w-full px-4 py-3"
              placeholder="0.00"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="expense_date" className="block text-sm font-medium text-white/60 mb-1">
              Data
            </label>
            <input
              id="expense_date"
              type="date"
              value={expense_date}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="glass-input w-full px-4 py-3"
              required
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-white/60 mb-1">
              Categoria
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="glass-input w-full px-4 py-3"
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
            <label htmlFor="notes" className="block text-sm font-medium text-white/60 mb-1">
              Notas (opcional)
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Notas adicionais..."
              className="glass-input w-full px-4 py-3"
              disabled={loading}
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="glass-pill flex-1 font-medium text-white/70 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="glass-pill flex-1 font-medium text-white bg-green-500/20 hover:bg-green-500/30 disabled:opacity-50"
            >
              {loading ? "A guardar..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
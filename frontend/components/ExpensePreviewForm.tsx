"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { ExpensePreview, ExpenseConfirmData, Expense, Account } from "@/lib/api";
import AccountSelector from "./AccountSelector";
import { toast } from "sonner";

const CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"];

interface Props {
  preview: ExpensePreview;
  onConfirm: (data: ExpenseConfirmData) => Promise<void>;
  onCancel: () => void;
  contas: Account[];
}

export default function ExpensePreviewForm({ preview, onConfirm, onCancel, contas }: Props) {
  // Form fields - initialized from preview
  const [merchant, setMerchant] = useState(preview.merchant);
  const [amount, setAmount] = useState(String(preview.amount));
  const [expense_date, setExpenseDate] = useState(preview.expense_date);
  const [category, setCategory] = useState(preview.category);
  const [account_id, setAccountId] = useState<string | null>(preview.duplicates[0]?.account_id ?? null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [duplicates, setDuplicates] = useState<Expense[]>(preview.duplicates);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);

  // Debounce refs
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Check duplicates when merchant/amount/date change
  const checkDuplicatesDebounced = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (!merchant.trim() || !amount || !expense_date) return;
      setCheckingDuplicates(true);
      try {
        const { verificarDuplicado } = await import("@/lib/api");
        const result = await verificarDuplicado(merchant, parseFloat(amount), expense_date);
        setDuplicates(result.duplicates);
      } catch {
        // Ignore errors during debounced check
      } finally {
        setCheckingDuplicates(false);
      }
    }, 500);
  }, [merchant, amount, expense_date]);

  useEffect(() => {
    checkDuplicatesDebounced();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [checkDuplicatesDebounced]);

  // When preview changes (new extraction), reset form
  useEffect(() => {
    setMerchant(preview.merchant);
    setAmount(String(preview.amount));
    setExpenseDate(preview.expense_date);
    setCategory(preview.category);
    setNotes("");
    setDuplicates(preview.duplicates);
  }, [preview]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!merchant.trim() || !amount || !expense_date || !category) {
      toast.error("Preenche todos os campos obrigatórios.");
      return;
    }
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error("Valor inválido.");
      return;
    }

    setLoading(true);
    try {
      const confirmData: ExpenseConfirmData = {
        merchant: merchant.trim(),
        amount: amountNum,
        currency: "EUR",
        expense_date,
        category,
        account_id,
        notes: notes.trim() || null,
        source: preview.source,
        raw_input: preview.raw_input,
      };
      await onConfirm(confirmData);
      toast.success("Despesa registada com sucesso!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registar despesa.");
    } finally {
      setLoading(false);
    }
  }

  // Format duplicates for display
  const formatDuplicate = (d: Expense) => {
    const date = new Date(d.expense_date).toLocaleDateString("pt-PT");
    return `${d.merchant} • ${d.amount.toFixed(2)}€ • ${date} • ${d.category}`;
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)]">
      <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">
        Confirma os dados da despesa
      </h3>

      {/* Warning for duplicates */}
      {(duplicates.length > 0 || preview.warning) && (
        <div className="rounded-[var(--radius-md)] bg-[var(--color-warning-muted)] border border-[var(--color-warning)] p-3">
          <div className="flex items-start gap-2">
            <span className="text-[var(--color-warning)] mt-0.5">⚠️</span>
            <div className="flex-1">
              <p className="text-sm font-medium text-[var(--color-warning)]">
                {preview.warning || `Encontrámos ${duplicates.length} despesa(s) semelhante(s).`}
              </p>
              <details className="mt-2 group">
                <summary className="text-xs text-[var(--color-warning)] cursor-pointer select-none hover:underline">
                  Ver duplicados ({duplicates.length})
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-[var(--color-warning)]">
                  {duplicates.slice(0, 5).map((d) => (
                    <li key={d.id} className="font-mono">{formatDuplicate(d)}</li>
                  ))}
                  {duplicates.length > 5 && (
                    <li className="italic">+{duplicates.length - 5} mais...</li>
                  )}
                </ul>
              </details>
            </div>
          </div>
        </div>
      )}

      {/* Form fields */}
      <div>
        <label htmlFor="merchant" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
          Merchant *
        </label>
        <input
          id="merchant"
          type="text"
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          maxLength={200}
          required
          className="w-full rounded-[var(--radius-md)] border border-[var(--border-input)] px-3 py-2 bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="amount" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Valor (€) *
          </label>
          <input
            id="amount"
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-input)] px-3 py-2 bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="expense_date" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Data *
          </label>
          <input
            id="expense_date"
            type="date"
            value={expense_date}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-input)] px-3 py-2 bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
          />
        </div>
      </div>

      <div>
        <label htmlFor="category" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
          Categoria *
        </label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
          className="w-full rounded-[var(--radius-md)] border border-[var(--border-input)] px-3 py-2 bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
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
          className="w-full rounded-[var(--radius-md)] border border-[var(--border-input)] px-3 py-2 bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
        />
      </div>

      {checkingDuplicates && (
        <div className="text-xs text-[var(--color-text-tertiary)] flex items-center gap-1">
          <span className="animate-spin">⟳</span>
          A verificar duplicados...
        </div>
      )}

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-[var(--radius-md)] bg-[var(--border-hover)] px-4 py-2 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)] transition-colors"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex-1 rounded-[var(--radius-md)] bg-[var(--color-positive)] px-4 py-2 text-sm font-medium text-[var(--color-base)] disabled:opacity-50 hover:bg-[var(--color-positive-hover)] transition-colors"
        >
          {loading ? "A gravar..." : "Confirmar e gravar"}
        </button>
      </div>
    </form>
  );
}
"use client";

import { useEffect, useRef, useState } from "react";
import { Expense } from "@/lib/api";

interface DeleteExpenseDialogProps {
  expense: Expense | null;
  onClose: () => void;
  onConfirm: (id: string) => Promise<void>;
}

export default function DeleteExpenseDialog({ expense, onClose, onConfirm }: DeleteExpenseDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Focus trap e autofocus no botão cancelar
  useEffect(() => {
    if (expense) {
      // Pequeno delay para garantir que o modal está renderizado
      setTimeout(() => {
        const cancelBtn = dialogRef.current?.querySelector('button[aria-label="Cancelar"]') as HTMLButtonElement;
        cancelBtn?.focus();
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

  const handleConfirm = async () => {
    console.log('[DeleteExpenseDialog] handleConfirm called for expense:', expense.id);
    setError("");
    setLoading(true);
    try {
      await onConfirm(expense.id);
      console.log('[DeleteExpenseDialog] onConfirm succeeded');
    } catch (err) {
      console.error('[DeleteExpenseDialog] onConfirm error:', err);
      setError(err instanceof Error ? err.message : "Erro ao apagar");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/50" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title">
      <div ref={dialogRef} className="bg-[var(--color-elevated)] rounded-[var(--radius-xl)] shadow-[var(--shadow-xl)] max-w-md w-full" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-[var(--border-hairline)]">
          <h2 id="delete-dialog-title" className="text-lg font-semibold text-[var(--color-text-primary)]">Apagar despesa</h2>
        </div>

        <div className="p-4 space-y-4">
          {error && (
            <div className="p-3 bg-[var(--color-negative-muted)] border border-[var(--color-negative)] rounded-[var(--radius-md)] text-[var(--color-negative)] text-sm" role="alert">
              {error}
            </div>
          )}

          <p className="text-[var(--color-text-secondary)]">
            Tem a certeza que quer apagar esta despesa?
          </p>

          <div className="bg-[var(--border-hairline)] rounded-[var(--radius-md)] p-3">
            <p className="font-medium text-[var(--color-text-primary)]">{expense.merchant}</p>
            <p className="text-sm text-[var(--color-text-tertiary)]">
              {expense.expense_date} • {expense.category} • <span className="font-mono font-semibold">{Number(expense.amount).toFixed(2)}€</span>
            </p>
          </div>

          <p className="text-sm text-[var(--color-negative)]">
            Esta ação não pode ser desfeita.
          </p>

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--border-hover)] transition-colors disabled:opacity-50"
              aria-label="Cancelar"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirm}
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-base)] bg-[var(--color-negative)] hover:bg-[var(--color-negative-hover)] disabled:bg-[var(--color-negative-muted)] transition-colors"
            >
              {loading ? "A apagar..." : "Apagar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
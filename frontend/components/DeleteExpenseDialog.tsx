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
    setError("");
    setLoading(true);
    try {
      await onConfirm(expense.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/50" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title">
      <div ref={dialogRef} className="glass-card shadow-[var(--shadow-xl)] max-w-md w-full" onClick={(e) => e.stopPropagation()} style={{borderRadius: '24px'}}>
        <div className="p-4 border-b border-white/10">
          <h2 id="delete-dialog-title" className="text-lg font-semibold text-white">Apagar despesa</h2>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {error && (
            <div className="glass-card p-3 border border-red-500/30 bg-red-500/5" role="alert">
              {error}
            </div>
          )}

          <p className="text-white/60">
            Tem a certeza que quer apagar esta despesa?
          </p>

          <div className="glass-card p-3">
            <p className="font-medium text-white">{expense.merchant}</p>
            <p className="text-sm text-white/50">
              {expense.expense_date} • {expense.category} • <span className="font-mono font-semibold text-white">{Number(expense.amount).toFixed(2)}€</span>
            </p>
          </div>

          <p className="text-sm text-red-400">
            Esta ação não pode ser desfeita.
          </p>

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              disabled={loading}
              className="glass-pill flex-1 font-medium text-white/70 disabled:opacity-50"
              aria-label="Cancelar"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirm}
              disabled={loading}
              className="glass-pill flex-1 font-medium text-red-400 disabled:opacity-50"
            >
              {loading ? "A apagar..." : "Apagar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
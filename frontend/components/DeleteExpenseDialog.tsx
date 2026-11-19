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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title">
      <div ref={dialogRef} className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 id="delete-dialog-title" className="text-lg font-semibold text-gray-900 dark:text-white">Apagar despesa</h2>
        </div>

        <div className="p-4 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm" role="alert">
              {error}
            </div>
          )}

          <p className="text-gray-700 dark:text-gray-300">
            Tem a certeza que quer apagar esta despesa?
          </p>

          <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">
            <p className="font-medium text-gray-900 dark:text-white">{expense.merchant}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {expense.expense_date} • {expense.category} • <span className="font-mono font-semibold">{expense.amount.toFixed(2)}€</span>
            </p>
          </div>

          <p className="text-sm text-red-600 dark:text-red-400">
            Esta ação não pode ser desfeita.
          </p>

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
              aria-label="Cancelar"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirm}
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 transition-colors"
            >
              {loading ? "A apagar..." : "Apagar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
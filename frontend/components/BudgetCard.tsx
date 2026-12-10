"use client";

import { BudgetStatus } from "@/lib/api";

// Union type for the data BudgetCard needs
type BudgetCardData = Pick<BudgetStatus, "budget_id" | "category" | "limit" | "spent" | "remaining" | "pct_used" | "status">;

interface BudgetCardProps {
  budget: BudgetCardData;
  onEdit?: (budget: BudgetCardData) => void;
  onDelete?: (budget_id: string) => void;
}

export default function BudgetCard({ budget, onEdit, onDelete }: BudgetCardProps) {
  const pct = Math.min(Math.max(budget.pct_used, 0), 100);
  const isExceeded = budget.status === "exceeded";
  const isWarning = budget.status === "warning";

  // Cor da barra baseada no status
  const barColor = isExceeded
    ? "bg-[var(--color-negative)]"
    : isWarning
    ? "bg-[var(--color-warning)]"
    : "bg-[var(--color-positive)]";

  // Cor do texto da percentagem
  const textColor = isExceeded
    ? "text-[var(--color-negative)]"
    : isWarning
    ? "text-[var(--color-warning)]"
    : "text-[var(--color-positive)]";

  return (
    <div className="glass-card p-5 space-y-3">
      {/* Header: Categoria + actions */}
      <div className="flex items-center justify-between">
        <span className="glass-pill px-3 py-1 text-xs font-medium">{budget.category}</span>
        <div className="flex items-center gap-1">
          {onEdit && (
            <button
              onClick={() => onEdit?.(budget)}
              className="glass-pill p-1.5 hover:bg-white/10 transition-colors"
              aria-label="Editar orçamento"
            >
              <svg className="w-4 h-4 text-white/70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete?.(budget.budget_id)}
              className="glass-pill p-1.5 hover:bg-white/10 transition-colors text-[var(--color-negative)]"
              aria-label="Apagar orçamento"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Valores */}
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <p className="text-white/45 text-xs">Limite</p>
          <p className="font-semibold text-white tabular-nums">{Number(budget.limit).toFixed(2)} €</p>
        </div>
        <div>
          <p className="text-white/45 text-xs">Gasto</p>
          <p className="font-semibold text-white tabular-nums">{Number(budget.spent).toFixed(2)} €</p>
        </div>
        <div>
          <p className="text-white/45 text-xs">Restante</p>
          <p className={`font-semibold tabular-nums ${budget.remaining >= 0 ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"}`}>
            {Number(budget.remaining).toFixed(2)} €
          </p>
        </div>
        <div>
          <p className="text-white/45 text-xs">Usado</p>
          <p className={`font-bold tabular-nums ${textColor}`}>{Number(pct).toFixed(0)}%</p>
        </div>
      </div>

      {/* Barra de progresso */}
      <div className="h-2 bg-white/10 rounded-full overflow-hidden">
        <div
          className={`${barColor} h-full rounded-full transition-all duration-300`}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${budget.category}: ${pct}% usado`}
        />
      </div>

      {/* Status badge */}
      <div className="flex items-center justify-between pt-1">
        <span className={`text-xs font-medium px-2 py-0.5 rounded ${barColor.replace("bg-", "bg-")} text-white`}>
          {budget.status === "ok" && "✓ Ok"}
          {budget.status === "warning" && "⚠ Atenção"}
          {budget.status === "exceeded" && "✗ Excedido"}
        </span>
        {budget.remaining < 0 && (
          <span className="text-xs text-[var(--color-negative)]">
            {Math.abs(Number(budget.remaining)).toFixed(2)} € acima
          </span>
        )}
      </div>
    </div>
  );
}
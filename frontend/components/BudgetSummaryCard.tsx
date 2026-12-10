"use client";

import { BudgetStatus } from "@/lib/api";
import Link from "next/link";

interface BudgetSummaryCardProps {
  budgets: BudgetStatus[];
}

export default function BudgetSummaryCard({ budgets }: BudgetSummaryCardProps) {
  if (!budgets || budgets.length === 0) {
    return null;
  }

  // Ordenar por % usado decrescente (mais próximos do limite primeiro)
  const sorted = [...budgets].sort((a, b) => b.pct_used - a.pct_used);
  const top3 = sorted.slice(0, 3);

  const hasWarningOrExceeded = top3.some((b) => b.status !== "ok");

  return (
    <div className="glass-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-white">Orçamentos</h3>
        <Link
          href="/orcamentos"
          className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
        >
          Ver todos
        </Link>
      </div>

      <div className="space-y-3">
        {top3.map((budget) => {
          const pct = Math.min(Math.max(budget.pct_used, 0), 100);
          const isExceeded = budget.status === "exceeded";
          const isWarning = budget.status === "warning";

          const barColor = isExceeded
            ? "bg-[var(--color-negative)]"
            : isWarning
            ? "bg-[var(--color-warning)]"
            : "bg-[var(--color-positive)]";

          const statusColor = isExceeded
            ? "text-[var(--color-negative)]"
            : isWarning
            ? "text-[var(--color-warning)]"
            : "text-[var(--color-positive)]";

          return (
            <div key={budget.budget_id} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="glass-pill px-2 py-0.5 text-xs font-medium">{budget.category}</span>
                <span className={`font-medium tabular-nums ${statusColor}`}>{Number(pct).toFixed(0)}%</span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`${barColor} h-full rounded-full transition-all duration-300`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-white/50">
                <span>{Number(budget.spent).toFixed(2)} € / {Number(budget.limit).toFixed(2)} €</span>
                {budget.remaining < 0 && (
                  <span className="text-[var(--color-negative)]">
                    {Math.abs(Number(budget.remaining)).toFixed(2)} € acima
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hasWarningOrExceeded && (
        <div className="pt-2 border-t border-white/10">
          <p className="text-xs text-[var(--color-warning)] flex items-center gap-1">
            <span>⚠</span>
            {top3.filter((b) => b.status === "exceeded").length > 0 && (
              <>
                {top3.filter((b) => b.status === "exceeded").length} excedido{top3.filter((b) => b.status === "exceeded").length > 1 ? "s" : ""}
                {top3.filter((b) => b.status === "warning").length > 0 && ", "}
              </>
            )}
            {top3.filter((b) => b.status === "warning").length > 0 && (
              <>
                {top3.filter((b) => b.status === "warning").length} em atenção
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
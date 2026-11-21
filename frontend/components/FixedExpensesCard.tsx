"use client";

import { RecurringExpenseSummary } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";

const frequencyLabels: Record<string, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
};

interface FixedExpensesCardProps {
  summary: RecurringExpenseSummary;
}

export default function FixedExpensesCard({ summary }: FixedExpensesCardProps) {
  return (
    <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--border-hairline)] p-[var(--space-card-padding)] sm:p-[var(--space-card-padding-lg)]">
      <h2 className="text-sm font-semibold text-[var(--color-text-primary)] mb-[var(--space-4)]">Encargos Fixos</h2>

      {/* Main metrics row */}
      <div className="grid grid-cols-2 gap-[var(--space-section-gap)] mb-[var(--space-section-gap-lg)]">
        <div className="bg-[var(--color-accent-muted)] rounded-[var(--radius-md)] p-[var(--space-card-padding)]">
          <p className="text-xs font-medium text-[var(--color-accent)] uppercase tracking-wider">Mensal (normalizado)</p>
          <p className="text-2xl sm:text-3xl font-bold text-[var(--color-accent)] mt-1 tabular-nums">{formatCurrency(summary.total_mensal)}</p>
        </div>
        <div className="bg-[var(--color-accent-muted)] rounded-[var(--radius-md)] p-[var(--space-card-padding)]">
          <p className="text-xs font-medium text-[var(--color-accent)] uppercase tracking-wider">Anual (normalizado)</p>
          <p className="text-2xl sm:text-3xl font-bold text-[var(--color-accent)] mt-1 tabular-nums">{formatCurrency(summary.total_anual)}</p>
        </div>
      </div>

      {/* Active count */}
      <div className="flex items-center justify-between mb-[var(--space-4)] p-3 bg-[var(--border-hairline)] rounded-[var(--radius-md)]">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Despesas ativas</span>
        <span className="text-xl font-bold text-[var(--color-text-primary)] tabular-nums">{summary.count_ativas}</span>
      </div>

      {/* By frequency */}
      {Object.keys(summary.por_frequencia).length > 0 && (
        <div>
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider mb-[var(--space-3)]">Por Frequência</p>
          <div className="space-y-[var(--space-3)]">
            {Object.entries(summary.por_frequencia).map(([freq, value]) => (
              <div key={freq} className="flex items-center justify-between text-sm">
                <span className="text-[var(--color-text-secondary)] capitalize">{frequencyLabels[freq] || freq}</span>
                <span className="font-medium text-[var(--color-text-primary)] tabular-nums">{formatCurrencyCompact(value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* By category */}
      {Object.keys(summary.por_categoria).length > 0 && (
        <div className="mt-[var(--space-section-gap)] pt-[var(--space-section-gap)] border-t border-[var(--border-hairline)]">
          <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider mb-[var(--space-3)]">Por Categoria</p>
          <div className="space-y-[var(--space-3)]">
            {Object.entries(summary.por_categoria)
              .sort(([, a], [, b]) => Number(b) - Number(a))
              .map(([cat, value]) => (
                <div key={cat} className="flex items-center justify-between text-sm">
                  <span className="text-[var(--color-text-secondary)]">{cat}</span>
                  <span className="font-medium text-[var(--color-text-primary)] tabular-nums">{formatCurrencyCompact(value)}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
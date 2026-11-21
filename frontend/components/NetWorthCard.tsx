"use client";

import { AccountsSummary } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";

interface NetWorthCardProps {
  data: AccountsSummary;
}

export default function NetWorthCard({ data }: NetWorthCardProps) {
  const isPositive = data.patrimonio_liquido >= 0;
  const debtRatio = data.total_ativos > 0 ? (data.total_passivos / data.total_ativos) * 100 : 0;

  return (
    <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--border-hairline)] p-[var(--space-card-padding)] sm:p-[var(--space-card-padding-lg)] overflow-hidden min-w-0">
      <div className="flex items-start justify-between mb-4 sm:mb-6">
        <div className="min-w-0">
          <h3 className="text-lg sm:text-xl font-semibold text-[var(--color-text-primary)] truncate">
            Património Líquido
          </h3>
          <p className="text-xs sm:text-sm text-[var(--color-text-tertiary)] mt-1 truncate">
            Ativos − Passivos
          </p>
        </div>
        <div className={`p-2 sm:p-3 rounded-[var(--radius-lg)] flex-shrink-0 ${isPositive ? "bg-[var(--color-positive-muted)]" : "bg-[var(--color-negative-muted)]"}`}>
          <svg
            className={`w-5 h-5 sm:w-6 sm:h-6 ${isPositive ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d={isPositive
                ? "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                : "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"}
            />
          </svg>
        </div>
      </div>

      <div className="space-y-3 sm:space-y-4">
        {/* Main value */}
        <div className={`p-3 sm:p-4 rounded-[var(--radius-md)] min-w-0 ${isPositive ? "bg-[var(--color-positive-muted)]" : "bg-[var(--color-negative-muted)]"}`}>
          <p className="text-xs sm:text-sm font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide truncate">
            Património
          </p>
          <p
            className={`text-2xl sm:text-3xl md:text-4xl font-bold tabular-nums truncate mt-1 ${isPositive ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"}`}
            title={formatCurrency(data.patrimonio_liquido)}
          >
            {formatCurrencyCompact(data.patrimonio_liquido)}
          </p>
        </div>

        {/* Assets / Liabilities grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-2)] sm:gap-[var(--space-3)]">
          <div className="p-3 sm:p-4 rounded-[var(--radius-md)] bg-[var(--color-accent-muted)] min-w-0">
            <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide truncate">
              Total Ativos
            </p>
            <p
              className="text-sm sm:text-base font-medium tabular-nums truncate mt-1 text-[var(--color-accent)]"
              title={formatCurrency(data.total_ativos)}
            >
              {formatCurrencyCompact(data.total_ativos)}
            </p>
          </div>
          <div className="p-3 sm:p-4 rounded-[var(--radius-md)] bg-[var(--color-accent-muted)] min-w-0">
            <p className="text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wide truncate">
              Total Passivos
            </p>
            <p
              className="text-sm sm:text-base font-medium tabular-nums truncate mt-1 text-[var(--color-accent)]"
              title={formatCurrency(data.total_passivos)}
            >
              {formatCurrencyCompact(data.total_passivos)}
            </p>
          </div>
        </div>

        {/* Debt ratio */}
        {data.total_ativos > 0 && (
          <div className="pt-3 border-t border-[var(--border-hairline)]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-medium text-[var(--color-text-tertiary)] truncate">
                Rácio Dívida / Ativos
              </span>
              <span className={`text-xs sm:text-sm font-bold ${debtRatio < 50 ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"}`}>
                {debtRatio.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 bg-[var(--border-hairline)] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${debtRatio < 50 ? "bg-[var(--color-positive)]" : "bg-[var(--color-negative)]"}`}
                style={{ width: `${Math.min(debtRatio, 100)}%` }}
              />
            </div>
            <p className="text-xs text-[var(--color-text-tertiary)] mt-1 truncate">
              {debtRatio < 50 ? "Situação saudável (< 50%)" : "Rácio elevado — atenção às dívidas"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
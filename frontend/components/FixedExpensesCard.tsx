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
    <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6">
      <h2 className="text-sm font-semibold text-slate-900 mb-4">Encargos Fixos</h2>

      {/* Main metrics row */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-blue-50 rounded-lg p-4">
          <p className="text-xs font-medium text-blue-700 uppercase tracking-wider">Mensal (normalizado)</p>
          <p className="text-2xl sm:text-3xl font-bold text-blue-900 mt-1 tabular-nums">{formatCurrency(summary.total_mensal)}</p>
        </div>
        <div className="bg-indigo-50 rounded-lg p-4">
          <p className="text-xs font-medium text-indigo-700 uppercase tracking-wider">Anual (normalizado)</p>
          <p className="text-2xl sm:text-3xl font-bold text-indigo-900 mt-1 tabular-nums">{formatCurrency(summary.total_anual)}</p>
        </div>
      </div>

      {/* Active count */}
      <div className="flex items-center justify-between mb-4 p-3 bg-slate-50 rounded-lg">
        <span className="text-sm font-medium text-slate-700">Despesas ativas</span>
        <span className="text-xl font-bold text-slate-900 tabular-nums">{summary.count_ativas}</span>
      </div>

      {/* By frequency */}
      {Object.keys(summary.por_frequencia).length > 0 && (
        <div>
          <p className="text-xs font-medium text-slate-600 uppercase tracking-wider mb-2">Por Frequência</p>
          <div className="space-y-2">
            {Object.entries(summary.por_frequencia).map(([freq, value]) => (
              <div key={freq} className="flex items-center justify-between text-sm">
                <span className="text-slate-600 capitalize">{frequencyLabels[freq] || freq}</span>
                <span className="font-medium text-slate-900 tabular-nums">{formatCurrencyCompact(value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* By category */}
      {Object.keys(summary.por_categoria).length > 0 && (
        <div className="mt-4 pt-4 border-t border-slate-200">
          <p className="text-xs font-medium text-slate-600 uppercase tracking-wider mb-2">Por Categoria</p>
          <div className="space-y-2">
            {Object.entries(summary.por_categoria)
              .sort(([, a], [, b]) => Number(b) - Number(a))
              .map(([cat, value]) => (
                <div key={cat} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{cat}</span>
                  <span className="font-medium text-slate-900 tabular-nums">{formatCurrencyCompact(value)}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
"use client";

import { Comparacao } from "@/lib/api";

interface ComparisonCardProps {
  comparacao: Comparacao | null;
  loading?: boolean;
}

export default function ComparisonCard({ comparacao, loading }: ComparisonCardProps) {
  if (loading) {
    return (
      <div className="glass-card p-6 animate-pulse">
        <div className="h-6 w-48 bg-white/10 rounded mb-4" />
        <div className="h-24 bg-white/5 rounded" />
      </div>
    );
  }

  if (!comparacao) {
    return null;
  }

  // Delta negativo = gastou menos = bom (verde)
  // Delta positivo = gastou mais = mau (vermelho)
  const corDelta = comparacao.delta_total < 0
    ? "text-[var(--color-positive)]"
    : "text-[var(--color-negative)]";
  const sinal = comparacao.delta_total > 0 ? "+" : "";

  return (
    <div className="glass-card p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-white tracking-tight">
          Comparação vs. Período Anterior
        </h2>
        <span className="text-xs text-white/45 uppercase tracking-wider">
          {comparacao.periodo}
        </span>
      </div>

      {/* Totais */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <p className="text-xs text-white/45 mb-1">Período atual</p>
          <p className="text-2xl font-bold tabular-nums text-white">
            {Number(comparacao.periodo_atual.total).toFixed(2)} €
          </p>
        </div>
        <div>
          <p className="text-xs text-white/45 mb-1">Período anterior</p>
          <p className="text-2xl font-bold tabular-nums text-white/60">
            {Number(comparacao.periodo_anterior.total).toFixed(2)} €
          </p>
        </div>
      </div>

      {/* Delta total */}
      <div className={`flex items-center gap-2 mb-4 text-sm font-medium ${corDelta}`}>
        <span>{sinal}{Number(comparacao.delta_total).toFixed(2)} €</span>
        <span className="text-xs opacity-80">({sinal}{Number(comparacao.delta_total_pct).toFixed(1)}%)</span>
      </div>

      {/* Variações por categoria (top 5) */}
      <div className="space-y-2">
        {Object.entries(comparacao.por_categoria)
          .filter(([, v]) => v.atual > 0 || v.anterior > 0)
          .sort((a, b) => Math.abs(b[1].delta_abs) - Math.abs(a[1].delta_abs))
          .slice(0, 5)
          .map(([cat, v]) => {
            const pos = v.delta_abs < 0;
            const c = pos ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]";
            const s = v.delta_abs > 0 ? "+" : "";
            return (
              <div key={cat} className="flex items-center justify-between text-sm">
                <span className="text-white/70">{cat}</span>
                <span className={`tabular-nums font-medium ${c}`}>
                  {s}{Number(v.delta_abs).toFixed(2)} € ({s}{Number(v.delta_pct).toFixed(0)}%)
                </span>
              </div>
            );
          })}
      </div>
    </div>
  );
}
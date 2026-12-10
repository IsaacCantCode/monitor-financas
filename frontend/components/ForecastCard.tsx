"use client";

import { useEffect, useState } from "react";
import { PrevisaoResponse, obterPrevisao } from "@/lib/api";

interface ForecastCardProps {
  className?: string;
}

export default function ForecastCard({ className = "" }: ForecastCardProps) {
  const [previsoes, setPrevisoes] = useState<PrevisaoResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    obterPrevisao()
      .then((data) => {
        if (!cancelled) {
          setPrevisoes(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className={`glass-card p-5 ${className}`}>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-lg">📈</span>
          <h3 className="font-semibold text-white">Previsão Próximo Mês</h3>
        </div>
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="animate-pulse flex items-center justify-between p-3 bg-white/5 rounded-lg">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-white/10 rounded-full" />
                <div className="w-24 h-4 bg-white/10 rounded" />
              </div>
              <div className="w-20 h-4 bg-white/10 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`glass-card p-5 ${className}`}>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-lg">📈</span>
          <h3 className="font-semibold text-white">Previsão Próximo Mês</h3>
        </div>
        <p className="text-[var(--color-negative)] text-sm">{error}</p>
      </div>
    );
  }

  if (previsoes.length === 0) {
    return (
      <div className={`glass-card p-5 ${className}`}>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-lg">📈</span>
          <h3 className="font-semibold text-white">Previsão Próximo Mês</h3>
        </div>
        <p className="text-white/50 text-sm text-center py-4">
          Adicione despesas nos últimos 3 meses para ver previsões baseadas em média móvel.
        </p>
      </div>
    );
  }

  const totalPrevisao = previsoes.reduce((acc, p) => acc + Number(p.previsao_proximo_mes), 0);

  return (
    <div className={`glass-card p-5 ${className}`}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <span className="text-lg">📈</span>
          <h3 className="font-semibold text-white">Previsão Próximo Mês</h3>
        </div>
        <span className="text-white/50 text-xs">Baseado em média móvel 3M</span>
      </div>

      <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
        {previsoes.slice(0, 5).map((previsao) => (
          <div
            key={previsao.categoria}
            className="flex items-center justify-between p-3 bg-white/5 rounded-lg"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="badge-coral px-2 py-1 rounded-full text-xs shrink-0">
                {previsao.categoria}
              </span>
              <div className="min-w-0">
                <p className="text-white/90 text-sm truncate">{previsao.categoria}</p>
                <p className="text-white/40 text-xs">
                  Média 3M: {Number(previsao.media_movel_3m).toFixed(2)}€
                </p>
              </div>
            </div>
            <span className="font-mono font-semibold text-white tabular-nums shrink-0">
              {Number(previsao.previsao_proximo_mes).toFixed(2)}€
            </span>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 pt-4 flex items-center justify-between">
        <span className="text-white/70 text-sm">Total Previsto</span>
        <span className="font-bold text-lg text-white tabular-nums">
          {Number(totalPrevisao).toFixed(2)}€
        </span>
      </div>
    </div>
  );
}
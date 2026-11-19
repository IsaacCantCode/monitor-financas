"use client";

import { ResumoFinanceiro } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact, formatPercent } from "@/lib/format";

interface KpiCardsProps {
  data: ResumoFinanceiro;
}

export default function KpiCards({ data }: KpiCardsProps) {
  const cards = [
    {
      label: "Rendimento",
      value: formatCurrencyCompact(data.total_rendimento),
      fullValue: formatCurrency(data.total_rendimento),
      color: "green",
      bg: "bg-green-50",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: "Despesas",
      value: formatCurrencyCompact(data.total_despesas),
      fullValue: formatCurrency(data.total_despesas),
      color: "red",
      bg: "bg-red-50",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7H4a2 2 0 01-2-2V5a2 2 0 012-2h16a2 2 0 012 2v2M9 17a2 2 0 00-2 2v2a2 2 0 002 2h6a2 2 0 002-2v-2a2 2 0 00-2-2H9z" />
        </svg>
      ),
    },
    {
      label: "Poupança",
      value: formatCurrencyCompact(data.poupanca),
      fullValue: formatCurrency(data.poupanca),
      color: data.poupanca >= 0 ? "blue" : "red",
      bg: data.poupanca >= 0 ? "bg-blue-50" : "bg-red-50",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      label: "Taxa Poupança",
      value: formatPercent(data.taxa_poupanca),
      fullValue: formatPercent(data.taxa_poupanca),
      color: data.taxa_poupanca >= 20 ? "green" : data.taxa_poupanca >= 10 ? "yellow" : "red",
      bg: data.taxa_poupanca >= 20 ? "bg-green-50" : data.taxa_poupanca >= 10 ? "bg-yellow-50" : "bg-red-50",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card, idx) => (
        <div
          key={idx}
          className={`rounded-xl p-4 sm:p-5 border transition-shadow hover:shadow-md ${card.bg} min-w-0`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs sm:text-sm font-medium text-slate-600 truncate">{card.label}</span>
            <div className={`p-2 rounded-lg flex-shrink-0 ${
              card.color === "green" ? "bg-green-100 text-green-600" :
              card.color === "red" ? "bg-red-100 text-red-600" :
              card.color === "blue" ? "bg-blue-100 text-blue-600" :
              "bg-yellow-100 text-yellow-600"
            }`}>
              {card.icon}
            </div>
          </div>
          <p
            className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums truncate"
            title={card.fullValue}
          >
            {card.value}
          </p>
        </div>
      ))}
    </div>
  );
}
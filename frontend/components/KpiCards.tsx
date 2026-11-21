"use client";

import { ResumoFinanceiro } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact, formatPercent } from "@/lib/format";

interface KpiCardsProps {
  data: ResumoFinanceiro;
}

interface CardConfig {
  label: string;
  value: string;
  fullValue: string;
  color: "positive" | "negative" | "accent" | "warning";
  icon: React.ReactNode;
}

export default function KpiCards({ data }: KpiCardsProps) {
  const cards: CardConfig[] = [
    {
      label: "Rendimento",
      value: formatCurrencyCompact(data.total_rendimento),
      fullValue: formatCurrency(data.total_rendimento),
      color: "positive",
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
      color: "negative",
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
      color: data.poupanca >= 0 ? "positive" : "negative",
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
      color: data.taxa_poupanca >= 20 ? "positive" : data.taxa_poupanca >= 10 ? "warning" : "negative",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
  ];

  const getColorClasses = (color: CardConfig["color"]) => {
    switch (color) {
      case "positive":
        return {
          cardBg: "bg-[var(--color-positive-muted)]",
          iconBg: "bg-[var(--color-positive-muted)]",
          iconColor: "text-[var(--color-positive)]",
          valueColor: "text-[var(--color-positive)]",
          labelColor: "text-[var(--color-text-secondary)]",
        };
      case "negative":
        return {
          cardBg: "bg-[var(--color-negative-muted)]",
          iconBg: "bg-[var(--color-negative-muted)]",
          iconColor: "text-[var(--color-negative)]",
          valueColor: "text-[var(--color-negative)]",
          labelColor: "text-[var(--color-text-secondary)]",
        };
      case "accent":
        return {
          cardBg: "bg-[var(--color-accent-muted)]",
          iconBg: "bg-[var(--color-accent-muted)]",
          iconColor: "text-[var(--color-accent)]",
          valueColor: "text-[var(--color-accent)]",
          labelColor: "text-[var(--color-text-secondary)]",
        };
      case "warning":
        return {
          cardBg: "bg-[var(--color-warning-muted)]",
          iconBg: "bg-[var(--color-warning-muted)]",
          iconColor: "text-[var(--color-warning)]",
          valueColor: "text-[var(--color-warning)]",
          labelColor: "text-[var(--color-text-secondary)]",
        };
    }
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-[var(--space-section-gap)]">
      {cards.map((card, idx) => {
        const colors = getColorClasses(card.color);
        return (
          <div
            key={idx}
            className={`rounded-[var(--radius-lg)] p-[var(--space-card-padding)] sm:p-[var(--space-card-padding-lg)] border border-[var(--border-hairline)] transition-shadow hover:shadow-[var(--shadow-md)] ${colors.cardBg} min-w-0 flex flex-col`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-medium truncate {colors.labelColor}">{card.label}</span>
              <div className={`p-2 rounded-[var(--radius-md)] flex-shrink-0 ${colors.iconBg} ${colors.iconColor}`}>
                {card.icon}
              </div>
            </div>
            <p
              className={`text-xl sm:text-2xl font-bold tabular-nums truncate ${colors.valueColor}`}
              title={card.fullValue}
            >
              {card.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
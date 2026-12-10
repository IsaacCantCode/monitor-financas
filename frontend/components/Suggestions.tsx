type Props = {
  sugestoes: string[];
  loading?: boolean;
  periodo?: string;
};

const PERIOD_LABELS: Record<string, string> = {
  semanal: "Semanal",
  mensal: "Mensal",
  bimestral: "Bimestral",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
  todo: "Todo o histórico",
};

export default function Suggestions({ sugestoes, loading, periodo }: Props) {
  const periodLabel = periodo ? PERIOD_LABELS[periodo] || periodo : "";

  if (loading) {
    return (
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] p-[var(--space-card-padding)] shadow-[var(--shadow-sm)]">
        <h2 className="mb-[var(--space-3)] font-semibold text-[var(--color-text-primary)]">
          Insights — {periodLabel}
        </h2>
        <div className="space-y-[var(--space-2)]">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-4 bg-[var(--border-hover)] rounded animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (sugestoes.length === 0) {
    return (
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] p-[var(--space-card-padding)] shadow-[var(--shadow-sm)]">
        <h2 className="mb-[var(--space-3)] font-semibold text-[var(--color-text-primary)]">
          Insights — {periodLabel}
        </h2>
        <p className="text-sm text-[var(--color-text-tertiary)]">Sem insights de momento.</p>
      </section>
    );
  }

  return (
    <section className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] p-[var(--space-card-padding)] shadow-[var(--shadow-sm)]">
      <h2 className="mb-[var(--space-3)] font-semibold text-[var(--color-text-primary)]">
        Insights — {periodLabel}
      </h2>
      <ul className="list-inside list-disc space-y-[var(--space-2)] text-sm text-[var(--color-text-secondary)]">
        {sugestoes.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </section>
  );
}
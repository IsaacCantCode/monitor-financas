type Props = { sugestoes: string[] };

export default function Suggestions({ sugestoes }: Props) {
  if (sugestoes.length === 0) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">Sem sugestões de momento.</p>;
  }

  return (
    <section className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] p-[var(--space-card-padding)] shadow-[var(--shadow-sm)]">
      <h2 className="mb-[var(--space-3)] font-semibold text-[var(--color-text-primary)]">Sugestões de poupança</h2>
      <ul className="list-inside list-disc space-y-[var(--space-2)] text-sm text-[var(--color-text-secondary)]">
        {sugestoes.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </section>
  );
}
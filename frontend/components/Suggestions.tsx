type Props = { sugestoes: string[] };

export default function Suggestions({ sugestoes }: Props) {
  if (sugestoes.length === 0) {
    return <p className="text-sm text-slate-500">Sem sugestões de momento.</p>;
  }

  return (
    <section className="rounded-lg border bg-white p-4 shadow-sm">
      <h2 className="mb-2 font-semibold">Sugestões de poupança</h2>
      <ul className="list-inside list-disc space-y-1 text-sm">
        {sugestoes.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </section>
  );
}

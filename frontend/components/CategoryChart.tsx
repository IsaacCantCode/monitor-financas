"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const categoryBadges: Record<string, string> = {
  "Alimentação": "badge-emerald",
  "Transporte": "badge-coral",
  "Saúde": "badge-amber",
  "Lazer": "badge-indigo",
  "Casa": "badge-violet",
  "Compras": "badge-rose",
  "Outros": "badge-emerald",
};

type Props = { totais: Record<string, number> };

export default function CategoryChart({ totais }: Props) {
  const data = Object.entries(totais).map(([categoria, total]) => ({ categoria, total }));

  if (data.length === 0) {
    return <div className="glass-card glass-neutral p-8 text-center"><p className="text-sm text-white/50">Sem despesas nos últimos 30 dias.</p></div>;
  }

  return (
    <div className="glass-card glass-neutral p-6">
      <h3 className="text-lg font-semibold text-white mb-4">Despesas por Categoria</h3>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
            <XAxis dataKey="categoria" tick={{ fill: "var(--color-text-tertiary)", fontSize: 12 }} />
            <YAxis tick={{ fill: "var(--color-text-tertiary)", fontSize: 12 }} />
            <Tooltip
              formatter={(valor) => `${Number(valor).toFixed(2)} €`}
              contentStyle={{
                backgroundColor: "var(--color-elevated)",
                border: "1px solid var(--border-hairline)",
                borderRadius: "var(--radius-md)",
                boxShadow: "var(--shadow-lg)",
              }}
            />
            <Bar dataKey="total" className="bar-emerald" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        {Object.keys(totais).map((cat) => (
          <span key={cat} className={`text-xs font-medium px-2 py-1 rounded-full ${categoryBadges[cat] || "badge-emerald"}`}>
            {cat}
          </span>
        ))}
      </div>
    </div>
  );
}
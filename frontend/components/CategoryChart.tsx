"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Props = { totais: Record<string, number> };

export default function CategoryChart({ totais }: Props) {
  const data = Object.entries(totais).map(([categoria, total]) => ({ categoria, total }));

  if (data.length === 0) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">Sem despesas nos últimos 30 dias.</p>;
  }

  return (
    <div className="h-72 w-full rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)]">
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
          <Bar dataKey="total" fill="var(--color-positive)" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
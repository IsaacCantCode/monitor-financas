"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Props = { totais: Record<string, number> };

export default function CategoryChart({ totais }: Props) {
  const data = Object.entries(totais).map(([categoria, total]) => ({ categoria, total }));

  if (data.length === 0) {
    return <p className="text-sm text-slate-500">Sem despesas nos últimos 30 dias.</p>;
  }

  return (
    <div className="h-72 w-full rounded-lg border bg-white p-4 shadow-sm">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="categoria" />
          <YAxis />
          <Tooltip formatter={(valor) => `${Number(valor).toFixed(2)} €`} />
          <Bar dataKey="total" fill="#059669" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

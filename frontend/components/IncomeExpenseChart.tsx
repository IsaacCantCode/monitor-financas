"use client";

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

interface ChartDataPoint {
  mes: string;
  rendimento: number;
  despesas: number;
  poupanca: number;
  despesas_fixas?: number;
  despesas_variaveis?: number;
}

interface IncomeExpenseChartProps {
  data: ChartDataPoint[];
  stacked?: boolean;
}

export default function IncomeExpenseChart({ data, stacked = false }: IncomeExpenseChartProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-PT", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 0,
    }).format(value);
  };

  if (!data || data.length === 0) {
    return (
      <div className="bg-white rounded-xl p-8 text-center">
        <p className="text-slate-500">Sem dados para o gráfico</p>
        <p className="text-sm text-slate-400 mt-1">Adicione rendimentos e despesas para ver a evolução</p>
      </div>
    );
  }

  // Calcular range do eixo Y para incluir valores negativos
  const allValues = data.flatMap(d => [d.rendimento, d.despesas, d.poupanca, d.despesas_fixas ?? 0, d.despesas_variaveis ?? 0]);
  const minValue = Math.min(0, ...allValues);
  const maxValue = Math.max(...allValues);
  const padding = (maxValue - minValue) * 0.1;

  const hasFixedExpenses = data.some(d => (d.despesas_fixas ?? 0) > 0);

  return (
    <div className="bg-white rounded-xl p-6">
      <h3 className="text-lg font-semibold text-slate-900 mb-4">Evolução Mensal</h3>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
            layout={stacked ? "vertical" : "horizontal"}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="mes"
              tick={{ fontSize: 12, fill: "#64748b" }}
              axisLine={{ stroke: "#e2e8f0" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 12, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCurrency}
              domain={[minValue - padding, maxValue + padding]}
            />
            <Tooltip
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              formatter={(value: any) => [value !== undefined ? formatCurrency(value) : "", ""]}
              labelFormatter={(label: React.ReactNode) => String(label)}
              contentStyle={{
                backgroundColor: "#fff",
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
              }}
            />
            <Legend
              layout="horizontal"
              align="center"
              verticalAlign="bottom"
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ paddingTop: 10 }}
            />
            <Bar
              dataKey="rendimento"
              name="Rendimento"
              fill="#22c55e"
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
              stackId={stacked ? "a" : undefined}
            />
            {hasFixedExpenses && stacked ? (
              <>
                <Bar
                  dataKey="despesas_fixas"
                  name="Despesas Fixas"
                  fill="#ef4444"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                  stackId="b"
                />
                <Bar
                  dataKey="despesas_variaveis"
                  name="Despesas Variáveis"
                  fill="#f97316"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                  stackId="b"
                />
              </>
            ) : (
              <Bar
                dataKey="despesas"
                name="Despesas"
                fill="#ef4444"
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                stackId={stacked ? "b" : undefined}
              />
            )}
            <Bar
              dataKey="poupanca"
              name="Poupança"
              fill="#3b82f6"
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
              stackId={stacked ? "c" : undefined}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
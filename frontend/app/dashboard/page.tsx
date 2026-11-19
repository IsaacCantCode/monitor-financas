"use client";

import { useEffect, useState } from "react";
import CategoryChart from "@/components/CategoryChart";
import Suggestions from "@/components/Suggestions";
import KpiCards from "@/components/KpiCards";
import IncomeExpenseChart from "@/components/IncomeExpenseChart";
import NetWorthCard from "@/components/NetWorthCard";
import FixedExpensesCard from "@/components/FixedExpensesCard";
import { formatCurrency } from "@/lib/format";
import {
  obterResumoFinanceiro,
  obterResumoContas,
  obterResumoHistorico,
  obterResumoDespesasFixas,
  ResumoFinanceiro,
  AccountsSummary,
  Periodo,
  ResumoHistorico,
  RecurringExpenseSummary,
} from "@/lib/api";

const PERIODOS: { value: Periodo; label: string }[] = [
  { value: "semanal", label: "Semanal (7 dias)" },
  { value: "mensal", label: "Mensal (30 dias)" },
  { value: "bimestral", label: "Bimestral (60 dias)" },
  { value: "trimestral", label: "Trimestral (90 dias)" },
  { value: "semestral", label: "Semestral (180 dias)" },
  { value: "anual", label: "Anual (365 dias)" },
  { value: "todo", label: "Todo o histórico" },
];

const PERIOD_LABELS: Record<Periodo, string> = Object.fromEntries(
  PERIODOS.map((p) => [p.value, p.label])
) as Record<Periodo, string>;

export default function DashboardPage() {
  const [resumo, setResumo] = useState<ResumoFinanceiro | null>(null);
  const [historico, setHistorico] = useState<ResumoHistorico | null>(null);
  const [contasSummary, setContasSummary] = useState<AccountsSummary>({
    total_ativos: 0,
    total_passivos: 0,
    patrimonio_liquido: 0,
  });
  const [despesasFixasSummary, setDespesasFixasSummary] = useState<RecurringExpenseSummary | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>("mensal");

  const carregar = async () => {
    try {
      const [resumoData, contasData, historicoData, despesasFixasData] = await Promise.all([
        obterResumoFinanceiro(periodo),
        obterResumoContas(),
        obterResumoHistorico(6),
        obterResumoDespesasFixas(),
      ]);
      setResumo(resumoData);
      setContasSummary(contasData);
      setHistorico(historicoData);
      setDespesasFixasSummary(despesasFixasData);
      setErro(null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao carregar o dashboard.");
    }
  };

  useEffect(() => {
    carregar();
  }, [periodo]);

  if (erro) return <p className="text-sm text-red-600">{erro}</p>;
  if (!resumo) return <p className="text-sm text-slate-500">A carregar...</p>;

  // Preparar dados para o gráfico de evolução (últimos 6 meses)
  const formatMonth = (mes: string) => {
    const [year, month] = mes.split("-").map(Number);
    const date = new Date(year, month - 1);
    return date.toLocaleDateString("pt-PT", { month: "short" });
  };

  const hasFixedExpenses = (despesasFixasSummary?.count_ativas ?? 0) > 0;

  const chartData = historico?.meses.map((m) => ({
    mes: formatMonth(m.mes),
    rendimento: m.rendimento,
    despesas: m.despesas,
    poupanca: m.poupanca,
    despesas_fixas: hasFixedExpenses ? Math.round(m.despesas * 0.4) : undefined, // approximation for historical
    despesas_variaveis: hasFixedExpenses ? Math.round(m.despesas * 0.6) : undefined,
  })) ?? [
    { mes: "M-5", rendimento: 0, despesas: 0, poupanca: 0 },
    { mes: "M-4", rendimento: 0, despesas: 0, poupanca: 0 },
    { mes: "M-3", rendimento: 0, despesas: 0, poupanca: 0 },
    { mes: "M-2", rendimento: 0, despesas: 0, poupanca: 0 },
    { mes: "M-1", rendimento: 0, despesas: 0, poupanca: 0 },
    {
      mes: "Atual",
      rendimento: resumo.total_rendimento,
      despesas: resumo.total_despesas,
      poupanca: resumo.poupanca,
      despesas_fixas: hasFixedExpenses ? resumo.encargos_fixos_mensal : undefined,
      despesas_variaveis: hasFixedExpenses ? resumo.despesas_variaveis : undefined,
    },
  ];

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-slate-900">{PERIOD_LABELS[periodo]}</h1>
        <select
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as Periodo)}
          className="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {PERIODOS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* KPI Cards */}
      <KpiCards data={resumo} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        {/* Coluna principal: gráfico + sugestões */}
        <div className="lg:col-span-2 space-y-6">
          <IncomeExpenseChart data={chartData} stacked={hasFixedExpenses} />
          <CategoryChart totais={resumo.por_categoria_despesa} />
          <Suggestions sugestoes={resumo.sugestoes || []} />
        </div>

        {/* Sidebar: Património Líquido + Encargos Fixos */}
        <div className="space-y-6">
          <NetWorthCard data={contasSummary} />

          {despesasFixasSummary && despesasFixasSummary.count_ativas > 0 && (
            <FixedExpensesCard summary={despesasFixasSummary} />
          )}

          {/* Resumo rápido */}
          <div className="bg-white rounded-xl p-4 border border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-3">Detalhe do Período</h3>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Rendimento total</dt>
                <dd className="font-medium text-green-700 truncate">
                  {formatCurrency(resumo.total_rendimento)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Despesas totais</dt>
                <dd className="font-medium text-red-700 truncate">
                  {formatCurrency(resumo.total_despesas)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Poupança</dt>
                <dd className={`font-medium ${resumo.poupanca >= 0 ? "text-blue-700" : "text-red-700"} truncate`}>
                  {formatCurrency(resumo.poupanca)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3">
                <dt className="text-slate-600">Taxa de poupança</dt>
                <dd className={`font-bold ${resumo.taxa_poupanca >= 20 ? "text-green-700" : resumo.taxa_poupanca >= 10 ? "text-yellow-700" : "text-red-700"}`}>
                  {resumo.taxa_poupanca.toFixed(1)}%
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </>
  );
}
"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import CategoryChart from "@/components/CategoryChart";
import Suggestions from "@/components/Suggestions";
import KpiCards from "@/components/KpiCards";
import IncomeExpenseChart from "@/components/IncomeExpenseChart";
import NetWorthCard from "@/components/NetWorthCard";
import FixedExpensesCard from "@/components/FixedExpensesCard";
import ExpenseTable from "@/components/ExpenseTable";
import ExpenseFilters from "@/components/ExpenseFilters";
import EditExpenseModal from "@/components/EditExpenseModal";
import DeleteExpenseDialog from "@/components/DeleteExpenseDialog";
import { formatCurrency } from "@/lib/format";
import {
  obterResumoFinanceiro,
  obterResumoContas,
  obterResumoHistorico,
  obterResumoDespesasFixas,
  listarDespesas,
  editarDespesa,
  apagarDespesa,
  obterContas,
  ResumoFinanceiro,
  AccountsSummary,
  Periodo,
  ResumoHistorico,
  RecurringExpenseSummary,
  Expense,
  ExpenseFilters as ExpenseFiltersType,
  Account,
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

  // Despesas state
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [expenseFilters, setExpenseFilters] = useState<ExpenseFiltersType>({
    limite: 50,
    offset: 0,
    categoria: "",
    periodo: "mensal",
    search: "",
    source: undefined,
  });

  // Contas state
  const [contas, setContas] = useState<Account[]>([]);

  // Modals
  const [expenseToEdit, setExpenseToEdit] = useState<Expense | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  const carregarDashboard = useCallback(async () => {
    try {
      const [resumoData, contasData, historicoData, despesasFixasData, contasList] = await Promise.all([
        obterResumoFinanceiro(periodo),
        obterResumoContas(),
        obterResumoHistorico(6),
        obterResumoDespesasFixas(),
        obterContas(),
      ]);
      setResumo(resumoData);
      setContasSummary(contasData);
      setHistorico(historicoData);
      setDespesasFixasSummary(despesasFixasData);
      setContas(contasList);
      setErro(null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao carregar o dashboard.");
    }
  }, [periodo]);

  const carregarDespesas = useCallback(async () => {
    setLoadingExpenses(true);
    try {
      const data = await listarDespesas(expenseFilters);
      setExpenses(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar despesas");
    } finally {
      setLoadingExpenses(false);
    }
  }, [expenseFilters]);

  const handleEdit = useCallback(async (expense: Expense, dados: { merchant: string; amount: number; expense_date: string; category: string; account_id: string | null; notes: string | null }) => {
    try {
      await editarDespesa(expense.id, dados);
      toast.success("Despesa atualizada");
      setExpenseToEdit(null);
      await Promise.all([carregarDashboard(), carregarDespesas()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar");
      throw err;
    }
  }, [carregarDashboard, carregarDespesas]);

  // Wrapper para o EditExpenseModal que espera (id, dados)
  const handleEditWrapper = useCallback(async (id: string, dados: { merchant: string; amount: number; expense_date: string; category: string; account_id: string | null; notes: string | null }) => {
    const expense = expenses.find(e => e.id === id);
    if (!expense) throw new Error("Despesa não encontrada");
    await handleEdit(expense, dados);
  }, [expenses, handleEdit]);

  const handleDelete = useCallback(async (id: string) => {
    try {
      await apagarDespesa(id);
      toast.success("Despesa apagada");
      setExpenseToDelete(null);
      await Promise.all([carregarDashboard(), carregarDespesas()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao apagar");
      throw err;
    }
  }, [carregarDashboard, carregarDespesas]);

  useEffect(() => {
    carregarDashboard();
  }, [carregarDashboard]);

  useEffect(() => {
    carregarDespesas();
  }, [carregarDespesas]);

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
    despesas_fixas: hasFixedExpenses ? Math.round(m.despesas * 0.4) : undefined,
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

  const handleFilterChange = (novosFiltros: { categoria: string; periodo: Periodo; search: string }) => {
    setExpenseFilters((prev) => ({
      ...prev,
      ...novosFiltros,
      offset: 0, // Reset pagination on filter change
    }));
  };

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
        {/* Coluna principal: gráfico + sugestões + despesas */}
        <div className="lg:col-span-2 space-y-6">
          <IncomeExpenseChart data={chartData} stacked={hasFixedExpenses} />
          <CategoryChart totais={resumo.por_categoria_despesa} />

          {/* Despesas - Tabela com filtros */}
          <section className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Despesas</h2>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {expenses.length} {expenses.length === 1 ? "despesa" : "despesas"}
              </span>
            </div>

            <ExpenseFilters filtros={expenseFilters} onChange={handleFilterChange} />

            <ExpenseTable
              expenses={expenses}
              loading={loadingExpenses}
              onEdit={setExpenseToEdit}
              onDelete={setExpenseToDelete}
              contas={contas}
            />

            {/* Load more button - placeholder for future pagination */}
            {expenses.length >= (expenseFilters.limite || 50) && (
              <div className="text-center pt-2">
                <button
                  onClick={() => setExpenseFilters((prev) => ({ ...prev, offset: (prev.offset || 0) + (prev.limite || 50) }))}
                  className="px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-500 hover:underline"
                >
                  Carregar mais
                </button>
              </div>
            )}
          </section>

          <Suggestions sugestoes={resumo.sugestoes || []} />
        </div>

        {/* Sidebar: Património Líquido + Encargos Fixos */}
        <div className="space-y-6">
          <NetWorthCard data={contasSummary} />

          {despesasFixasSummary && despesasFixasSummary.count_ativas > 0 && (
            <FixedExpensesCard summary={despesasFixasSummary} />
          )}

          {/* Resumo rápido */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-3">Detalhe do Período</h3>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-gray-400">Rendimento total</dt>
                <dd className="font-medium text-green-700 dark:text-green-400 truncate">
                  {formatCurrency(resumo.total_rendimento)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-gray-400">Despesas totais</dt>
                <dd className="font-medium text-red-700 dark:text-red-400 truncate">
                  {formatCurrency(resumo.total_despesas)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-gray-400">Poupança</dt>
                <dd className={`font-medium ${resumo.poupanca >= 0 ? "text-blue-700 dark:text-blue-400" : "text-red-700 dark:text-red-400"} truncate`}>
                  {formatCurrency(resumo.poupanca)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-gray-700 pt-3">
                <dt className="text-slate-600 dark:text-gray-400">Taxa de poupança</dt>
                <dd className={`font-bold ${resumo.taxa_poupanca >= 20 ? "text-green-700 dark:text-green-400" : resumo.taxa_poupanca >= 10 ? "text-yellow-700 dark:text-yellow-400" : "text-red-700 dark:text-red-400"}`}>
                  {resumo.taxa_poupanca.toFixed(1)}%
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Modals */}
      <EditExpenseModal
        expense={expenseToEdit}
        onClose={() => setExpenseToEdit(null)}
        onSave={handleEditWrapper}
      />
      <DeleteExpenseDialog
        expense={expenseToDelete}
        onClose={() => setExpenseToDelete(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}
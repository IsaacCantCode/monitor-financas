"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import Suggestions from "@/components/Suggestions";
import ExpenseFilters from "@/components/ExpenseFilters";
import EditExpenseModal from "@/components/EditExpenseModal";
import DeleteExpenseDialog from "@/components/DeleteExpenseDialog";
import ComparisonCard from "@/components/ComparisonCard";
import BudgetSummaryCard from "@/components/BudgetSummaryCard";
import AlertBanner from "@/components/AlertBanner";
import ForecastCard from "@/components/ForecastCard";
import { formatCurrency } from "@/lib/format";

// Dynamic imports for heavy Recharts components (lazy-loaded, no SSR)
const CategoryChart = dynamic(() => import("@/components/CategoryChart"), { ssr: false });
const IncomeExpenseChart = dynamic(() => import("@/components/IncomeExpenseChart"), { ssr: false });
const KpiCards = dynamic(() => import("@/components/KpiCards"), { ssr: false });
const NetWorthCard = dynamic(() => import("@/components/NetWorthCard"), { ssr: false });
const FixedExpensesCard = dynamic(() => import("@/components/FixedExpensesCard"), { ssr: false });
const ExpenseTable = dynamic(() => import("@/components/ExpenseTable"), { ssr: false });
import {
  obterResumoFinanceiro,
  obterResumoContas,
  obterResumoHistorico,
  obterResumoDespesasFixas,
  listarDespesas,
  editarDespesa,
  apagarDespesa,
  obterContas,
  obterInsights,
  obterComparacao,
  obterStatusOrcamentos,
  obterAlertasAtivos,
  ResumoFinanceiro,
  AccountsSummary,
  Periodo,
  ResumoHistorico,
  RecurringExpenseSummary,
  Expense,
  ExpenseFilters as ExpenseFiltersType,
  Account,
  InsightsResponse,
  Comparacao,
  BudgetStatus,
  ActiveAlert,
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

  // Insights state (FASE 10)
  const [insights, setInsights] = useState<string[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // Comparison state (FASE 11)
  const [comparacao, setComparacao] = useState<Comparacao | null>(null);
  const [loadingComparacao, setLoadingComparacao] = useState(false);

  // Budget status state (FASE 12 - US-19)
  const [orcamentosStatus, setOrcamentosStatus] = useState<BudgetStatus[]>([]);

  // Alerts state (FASE 12 - US-18)
  const [alertas, setAlertas] = useState<ActiveAlert[]>([]);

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

  // Wrapper para o EditExpenseModal - passa a expense diretamente (evita dependência de `expenses`)
  const handleEditWrapper = useCallback(async (_id: string, dados: { merchant: string; amount: number; expense_date: string; category: string; account_id: string | null; notes: string | null }) => {
    if (!expenseToEdit) throw new Error("Despesa não encontrada");
    await handleEdit(expenseToEdit, dados);
  }, [expenseToEdit, handleEdit]);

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

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregarDashboard();
  }, [carregarDashboard]);

  useEffect(() => {
    carregarDespesas();
  }, [carregarDespesas]);

  // Fetch insights when period changes (FASE 10)
  useEffect(() => {
    let cancelled = false;
    setLoadingInsights(true);
    obterInsights(periodo)
      .then((data: InsightsResponse) => {
        if (!cancelled) setInsights(data.insights);
      })
      .catch(() => {
        if (!cancelled) setInsights(["Não foi possível gerar insights."]);
      })
      .finally(() => {
        if (!cancelled) setLoadingInsights(false);
      });
    return () => {
      cancelled = true;
    };
  }, [periodo]);

  // Fetch comparison when period changes (FASE 11)
  useEffect(() => {
    let cancelled = false;
    setLoadingComparacao(true);
    obterComparacao(periodo)
      .then((data: Comparacao) => {
        if (!cancelled) setComparacao(data);
      })
      .catch(() => {
        if (!cancelled) setComparacao(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingComparacao(false);
      });
    return () => {
      cancelled = true;
    };
  }, [periodo]);

  // Fetch budget status when period changes (FASE 12 - US-19)
  useEffect(() => {
    let cancelled = false;
    // Mapear período do dashboard para período de orçamento
    const budgetPeriod = periodo === "semanal" || periodo === "mensal" || periodo === "bimestral"
      ? "mensal"
      : periodo === "trimestral" || periodo === "semestral"
      ? "trimestral"
      : "anual";
    obterStatusOrcamentos(budgetPeriod)
      .then((data) => {
        if (!cancelled) setOrcamentosStatus(data.budgets);
      })
      .catch(() => {
        if (!cancelled) setOrcamentosStatus([]);
      });
    return () => {
      cancelled = true;
    };
  }, [periodo]);

  // Fetch active alerts when period changes (FASE 12 - US-18)
  useEffect(() => {
    let cancelled = false;
    obterAlertasAtivos()
      .then((data) => {
        if (!cancelled) setAlertas(data);
      })
      .catch(() => {
        if (!cancelled) setAlertas([]);
      });
    return () => {
      cancelled = true;
    };
  }, [periodo]);

  // Stable sorted expenses - prevents render loop from unstable sort
  // Must be before conditional returns to maintain hook order
  const sortedExpenses = useMemo(() => {
    return [...expenses].sort((a, b) => {
      // Primary: expense_date DESC
      const dateA = new Date(a.expense_date).getTime();
      const dateB = new Date(b.expense_date).getTime();
      if (dateB !== dateA) return dateB - dateA;

      // Secondary: created_at DESC
      const createdA = new Date(a.created_at).getTime();
      const createdB = new Date(b.created_at).getTime();
      if (createdB !== createdA) return createdB - createdA;

      // Tertiary: id ASC (final tiebreaker)
      return a.id.localeCompare(b.id);
    });
  }, [expenses]);

  // Handlers must be before early returns to maintain hook order
  const handleFilterChange = useCallback((novosFiltros: { categoria: string; periodo: Periodo; search: string }) => {
    setExpenseFilters((prev) => ({
      ...prev,
      ...novosFiltros,
      offset: 0, // Reset pagination on filter change
    }));
  }, []);

  if (erro) return <p className="text-sm text-[var(--color-negative)]">{erro}</p>;
  if (!resumo) return <p className="text-sm text-[var(--color-text-tertiary)]">A carregar...</p>;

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

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-[var(--space-section-gap-lg)]">
        <h1 className="text-xl font-semibold text-white">{PERIOD_LABELS[periodo]}</h1>
        <select
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as Periodo)}
          className="glass-input max-w-[280px] px-4 py-2 text-sm"
        >
          {PERIODOS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {/* Alertas ativos (FASE 12 - US-18) */}
      <AlertBanner alerts={alertas} />

      {/* KPI Cards - Fixed grid: 2 cols mobile, 4 desktop */}
      <KpiCards data={resumo} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-[var(--space-section-gap-lg)] mt-[var(--space-section-gap-lg)]">
        {/* Coluna principal: gráfico + sugestões + despesas */}
        <div className="lg:col-span-2 space-y-6">
          <IncomeExpenseChart data={chartData} stacked={hasFixedExpenses} />
          <CategoryChart totais={resumo.por_categoria_despesa} />

          {/* Despesas - Tabela com filtros */}
          <section className="glass-card p-6 space-y-[var(--space-section-gap)]">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Despesas</h2>
              <span className="text-sm text-white/50">
                {expenses.length} {expenses.length === 1 ? "despesa" : "despesas"}
              </span>
            </div>

            <ExpenseFilters filtros={expenseFilters} onChange={handleFilterChange} />

            <ExpenseTable
              expenses={sortedExpenses}
              loading={loadingExpenses}
              onEdit={setExpenseToEdit}
              onDelete={setExpenseToDelete}
              contas={contas}
            />

            {/* Load more button - placeholder for future pagination */}
            {expenses.length >= (expenseFilters.limite || 50) && (
              <div className="text-center pt-[var(--space-2)]">
                <button
                  onClick={() => setExpenseFilters((prev) => ({ ...prev, offset: (prev.offset || 0) + (prev.limite || 50) }))}
                  className="px-4 py-2 text-sm font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                >
                  Carregar mais
                </button>
              </div>
            )}
          </section>

          <Suggestions sugestoes={insights} loading={loadingInsights} periodo={periodo} />
        </div>

        {/* Sidebar: Património Líquido + Encargos Fixos + Comparação + Orçamentos */}
        <div className="space-y-[var(--space-section-gap-lg)]">
          <NetWorthCard data={contasSummary} />

          {despesasFixasSummary && despesasFixasSummary.count_ativas > 0 && (
            <FixedExpensesCard summary={despesasFixasSummary} />
          )}

          {/* Comparação de Períodos (FASE 11) */}
          <ComparisonCard comparacao={comparacao} loading={loadingComparacao} />

          {/* Orçamentos (FASE 12 - US-19) */}
          <BudgetSummaryCard budgets={orcamentosStatus} />

          {/* Previsão Próximo Mês (FASE 12 - US-20) */}
          <ForecastCard />

          {/* Resumo rápido */}
          <div className="glass-card p-6">
            <h3 className="font-semibold text-white mb-[var(--space-3)]">Detalhe do Período</h3>
            <dl className="space-y-[var(--space-3)] text-sm">
              <div className="flex justify-between">
                <dt className="text-white/60">Rendimento total</dt>
                <dd className="font-medium text-green-400 truncate">
                  {formatCurrency(resumo.total_rendimento)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/60">Despesas totais</dt>
                <dd className="font-medium text-red-400 truncate">
                  {formatCurrency(resumo.total_despesas)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/60">Poupança</dt>
                <dd className={`font-medium ${resumo.poupanca >= 0 ? "text-indigo-400" : "text-red-400"} truncate`}>
                  {formatCurrency(resumo.poupanca)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-3">
                <dt className="text-white/60">Taxa de poupança</dt>
                <dd className={`font-bold ${resumo.taxa_poupanca >= 20 ? "text-green-400" : resumo.taxa_poupanca >= 10 ? "text-amber-400" : "text-red-400"}`}>
                  {Number(resumo.taxa_poupanca).toFixed(1)}%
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
"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import BudgetCard from "@/components/BudgetCard";
import {
  obterOrcamentos,
  criarOrcamento,
  atualizarOrcamento,
  apagarOrcamento,
  obterStatusOrcamentos,
  Budget,
  BudgetStatus,
} from "@/lib/api";

const CATEGORIES = [
  "Alimentação",
  "Transporte",
  "Saúde",
  "Lazer",
  "Casa",
  "Compras",
  "Outros",
] as const;

const PERIODS = [
  { value: "mensal", label: "Mensal" },
  { value: "trimestral", label: "Trimestral" },
  { value: "anual", label: "Anual" },
] as const;

export default function OrcamentosPage() {
  const [orcamentos, setOrcamentos] = useState<Budget[]>([]);
  const [statusOrcamentos, setStatusOrcamentos] = useState<BudgetStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState<"mensal" | "trimestral" | "anual">("mensal");

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [formData, setFormData] = useState({
    category: "Alimentação",
    amount: "",
    period: "mensal" as "mensal" | "trimestral" | "anual",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const carregarDados = useCallback(async () => {
    try {
      const [orcamentosData, statusData] = await Promise.all([
        obterOrcamentos(),
        obterStatusOrcamentos(selectedPeriod),
      ]);
      setOrcamentos(orcamentosData);
      setStatusOrcamentos(statusData.budgets);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar orçamentos");
    }
  }, [selectedPeriod]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    carregarDados().finally(() => setLoading(false));
  }, [carregarDados]);

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!formData.category) errors.category = "Categoria obrigatória";
    if (!formData.amount || parseFloat(formData.amount) <= 0) errors.amount = "Valor deve ser maior que 0";
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const payload = {
      category: formData.category,
      amount: parseFloat(formData.amount),
      period: formData.period,
    };

    try {
      if (editingBudget) {
        await atualizarOrcamento(editingBudget.id, payload);
        toast.success("Orçamento atualizado");
      } else {
        await criarOrcamento(payload);
        toast.success("Orçamento criado");
      }
      setIsModalOpen(false);
      setEditingBudget(null);
      setFormData({ category: "Alimentação", amount: "", period: "mensal" });
      await carregarDados();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    }
  };

  const handleEdit = (budget: Budget) => {
    setEditingBudget(budget);
    setFormData({
      category: budget.category,
      amount: budget.amount.toString(),
      period: budget.period,
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem a certeza que quer apagar este orçamento?")) return;
    try {
      await apagarOrcamento(id);
      toast.success("Orçamento apagado");
      await carregarDados();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao apagar");
    }
  };

  const openCreateModal = () => {
    setEditingBudget(null);
    setFormData({ category: "Alimentação", amount: "", period: "mensal" });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Filtrar orçamentos pelo período selecionado
  const orcamentosFiltrados = orcamentos.filter((o) => o.period === selectedPeriod);
  // Criar mapa de status por budget_id
  const statusMap = new Map(statusOrcamentos.map((s) => [s.budget_id, s]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-xl font-semibold text-white">Orçamentos</h1>
        <div className="flex items-center gap-3">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as "mensal" | "trimestral" | "anual")}
            className="glass-input px-4 py-2 text-sm max-w-[180px]"
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <button onClick={openCreateModal} className="liquid-control px-4 py-2">
            + Novo Orçamento
          </button>
        </div>
      </div>

      {/* Totais do período */}
      {statusOrcamentos.length > 0 && (
        <div className="glass-card p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <p className="text-white/45 text-xs">Total Limite</p>
              <p className="font-bold text-white text-lg tabular-nums">
                {statusOrcamentos.reduce((acc, s) => acc + s.limit, 0).toFixed(2)} €
              </p>
            </div>
            <div>
              <p className="text-white/45 text-xs">Total Gasto</p>
              <p className="font-bold text-[var(--color-negative)] text-lg tabular-nums">
                {statusOrcamentos.reduce((acc, s) => acc + s.spent, 0).toFixed(2)} €
              </p>
            </div>
            <div>
              <p className="text-white/45 text-xs">Total Restante</p>
              <p className={`font-bold text-lg tabular-nums ${
                statusOrcamentos.reduce((acc, s) => acc + s.remaining, 0) >= 0
                  ? "text-[var(--color-positive)]"
                  : "text-[var(--color-negative)]"
              }`}>
                {statusOrcamentos.reduce((acc, s) => acc + s.remaining, 0).toFixed(2)} €
              </p>
            </div>
            <div>
              <p className="text-white/45 text-xs">Média % Usado</p>
              <p className="font-bold text-white text-lg tabular-nums">
                {(statusOrcamentos.reduce((acc, s) => acc + s.pct_used, 0) / statusOrcamentos.length).toFixed(0)}%
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Grid de orçamentos */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="glass-card p-5 animate-pulse space-y-3">
              <div className="h-4 w-24 bg-white/10 rounded" />
              <div className="h-4 w-32 bg-white/10 rounded" />
              <div className="h-2 bg-white/10 rounded-full" />
            </div>
          ))}
        </div>
      ) : orcamentosFiltrados.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <svg className="w-16 h-16 mx-auto text-white/30 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-white/60 mb-2">Nenhum orçamento para este período</p>
          <p className="text-white/40 text-sm mb-4">Crie o seu primeiro orçamento para começar a controlar os gastos por categoria</p>
          <button onClick={openCreateModal} className="liquid-control px-6 py-2">
            Criar Orçamento
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {orcamentosFiltrados.map((orcamento) => {
            const status = statusMap.get(orcamento.id);
            const cardData = status || {
              budget_id: orcamento.id,
              category: orcamento.category,
              limit: orcamento.amount,
              spent: 0,
              remaining: orcamento.amount,
              pct_used: 0,
              status: "ok" as const,
            };
            return (
              <BudgetCard
                key={orcamento.id}
                budget={cardData}
                onEdit={(data) => handleEdit({
                  id: data.budget_id,
                  category: data.category,
                  amount: data.limit,
                  period: orcamento.period,
                  created_at: orcamento.created_at,
                  updated_at: orcamento.updated_at,
                })}
                onDelete={handleDelete}
              />
            );
          })}
        </div>
      )}

      {/* Modal Criar/Editar */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}>
          <div className="glass-card w-full max-w-md p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-white">{editingBudget ? "Editar Orçamento" : "Novo Orçamento"}</h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-white/70 mb-1">Categoria</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                  className="glass-input w-full px-4 py-2"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {formErrors.category && <p className="text-[var(--color-negative)] text-xs mt-1">{formErrors.category}</p>}
              </div>

              <div>
                <label className="block text-sm text-white/70 mb-1">Limite (€)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData((prev) => ({ ...prev, amount: e.target.value }))}
                  className="glass-input w-full px-4 py-2"
                  placeholder="Ex: 300.00"
                />
                {formErrors.amount && <p className="text-[var(--color-negative)] text-xs mt-1">{formErrors.amount}</p>}
              </div>

              <div>
                <label className="block text-sm text-white/70 mb-1">Período</label>
                <select
                  value={formData.period}
                  onChange={(e) => setFormData((prev) => ({ ...prev, period: e.target.value as "mensal" | "trimestral" | "anual" }))}
                  className="glass-input w-full px-4 py-2"
                >
                  {PERIODS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-white/70 hover:text-white"
                >
                  Cancelar
                </button>
                <button type="submit" className="liquid-control px-5 py-2">
                  {editingBudget ? "Guardar" : "Criar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
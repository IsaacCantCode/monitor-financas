"use client";

import { useState, useEffect, useCallback } from "react";
import { RecurringExpense, RecurringExpenseCreate, RecurringExpenseSummary, obterDespesasFixas, criarDespesaFixa, atualizarDespesaFixa, apagarDespesaFixa, obterResumoDespesasFixas } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";
import { GlassPill } from "@/components/ui";

const RECURRING_CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"] as const;
const FREQUENCIES = ["mensal", "trimestral", "semestral", "anual"] as const;

const frequencyLabels: Record<string, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
};

const frequencyToMonthlyMultiplier: Record<string, number> = {
  mensal: 1,
  trimestral: 1/3,
  semestral: 1/6,
  anual: 1/12,
};

export default function DespesasFixasPage() {
  const [despesasFixas, setDespesasFixas] = useState<RecurringExpense[]>([]);
  const [summary, setSummary] = useState<RecurringExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<RecurringExpenseCreate>({
    merchant: "",
    amount: 0,
    currency: "EUR",
    category: "Outros",
    frequency: "mensal",
    start_date: new Date().toISOString().split("T")[0],
    end_date: null,
    notes: "",
    active: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [expenses, summaryData] = await Promise.all([
        obterDespesasFixas(),
        obterResumoDespesasFixas(),
      ]);
      setDespesasFixas(expenses);
      setSummary(summaryData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar despesas fixas");
    } finally {
      setLoading(false);
    }
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await atualizarDespesaFixa(editingId, formData);
      } else {
        await criarDespesaFixa(formData);
      }
      setShowForm(false);
      setEditingId(null);
      resetForm();
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao guardar");
    }
  };

  const handleEdit = (expense: RecurringExpense) => {
    setEditingId(expense.id);
    setFormData({
      merchant: expense.merchant,
      amount: expense.amount,
      currency: expense.currency,
      category: expense.category,
      frequency: expense.frequency,
      start_date: expense.start_date,
      end_date: expense.end_date,
      notes: expense.notes || "",
      active: expense.active,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem a certeza que quer apagar esta despesa fixa?")) return;
    try {
      await apagarDespesaFixa(id);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar");
    }
  };

  const resetForm = () => {
    setFormData({
      merchant: "",
      amount: 0,
      currency: "EUR",
      category: "Outros",
      frequency: "mensal",
      start_date: new Date().toISOString().split("T")[0],
      end_date: null,
      notes: "",
      active: true,
    });
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    resetForm();
  };

  const getMonthlyEquivalent = (amount: number, frequency: string) => {
    return amount * (frequencyToMonthlyMultiplier[frequency] || 1);
  };

  const totalMensal = despesasFixas.reduce((sum, d) => sum + getMonthlyEquivalent(d.amount, d.frequency), 0);

  return (
    <div className="space-y-[var(--space-section-gap-lg)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-white">Despesas Fixas / Recorrentes</h1>
        <GlassPill
          onClick={() => { resetForm(); setShowForm(true); }}
          className="liquid-control"
        >
          + Nova Despesa Fixa
        </GlassPill>
      </div>

      {error && (
        <div className="glass-card glass-neutral p-4 border border-red-500/30 bg-red-500/5" role="alert">
          {error}
        </div>
      )}

      {/* Summary Card */}
      {summary && (
        <div className="glass-card glass-neutral p-6">
          <h2 className="text-sm font-semibold text-white mb-[var(--space-4)]">Resumo de Encargos Fixos</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--space-section-gap)]">
            <div className="glass-card glass-neutral p-4">
              <p className="text-xs font-medium text-indigo-400 uppercase tracking-wider">Mensal (normalizado)</p>
              <p className="text-2xl sm:text-3xl font-bold text-indigo-400 mt-1">{formatCurrency(summary.total_mensal)}</p>
            </div>
            <div className="glass-card glass-neutral p-4">
              <p className="text-xs font-medium text-amber-400 uppercase tracking-wider">Anual (normalizado)</p>
              <p className="text-2xl sm:text-3xl font-bold text-amber-400 mt-1">{formatCurrency(summary.total_anual)}</p>
            </div>
            <div className="glass-card glass-neutral p-4">
              <p className="text-xs font-medium text-green-400 uppercase tracking-wider">Despesas Ativas</p>
              <p className="text-2xl sm:text-3xl font-bold text-green-400 mt-1">{summary.count_ativas}</p>
            </div>
            <div className="glass-card glass-neutral p-4">
              <p className="text-xs font-medium text-indigo-400 uppercase tracking-wider">Por Frequência</p>
              <div className="mt-1 space-y-1 text-sm">
                {Object.entries(summary.por_frequencia).map(([freq, value]) => (
                  <div key={freq} className="flex justify-between">
                    <span className="text-white/50 capitalize">{frequencyLabels[freq] || freq}</span>
                    <span className="font-medium text-white">{formatCurrencyCompact(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="glass-card glass-neutral p-4 sm:p-6 overflow-hidden">
        {loading ? (
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-accent)]"></div>
            <p className="text-white/50 mt-2">A carregar...</p>
          </div>
        ) : despesasFixas.length === 0 ? (
          <div className="p-8 text-center">
            <svg className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-white/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            <h3 className="mt-4 text-lg sm:text-xl text-white">Sem despesas fixas registadas</h3>
            <p className="text-white/40 mt-2">Adicione a sua primeira despesa recorrente para começar a acompanhar</p>
            <GlassPill
              onClick={() => { resetForm(); setShowForm(true); }}
              className="mt-4 liquid-control"
            >
              Adicionar Despesa Fixa
            </GlassPill>
          </div>
        ) : (
          <>
            {/* Mobile Cards View */}
            <div className="sm:hidden space-y-3">
              {despesasFixas.map((expense) => (
                <div key={expense.id} className="glass-card glass-neutral p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-white truncate">{expense.merchant}</span>
                        <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full badge-indigo flex-shrink-0">
                          {expense.category}
                        </span>
                        <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-white/5 text-white/50 flex-shrink-0">
                          {frequencyLabels[expense.frequency]}
                        </span>
                        {!expense.active && (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-white/5 text-red-400 flex-shrink-0">
                            Inativa
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-white/50 mt-1">Início: {expense.start_date} {expense.end_date ? `· Fim: ${expense.end_date}` : ""}</p>
                      {expense.notes && <p className="text-sm text-white/50 mt-1 truncate">{expense.notes}</p>}
                      <p className="text-xs text-white/40 mt-1">Equiv. mensal: {formatCurrency(getMonthlyEquivalent(expense.amount, expense.frequency))}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-medium text-white whitespace-nowrap">{formatCurrency(expense.amount)}</span>
                      <button
                        onClick={() => handleEdit(expense)}
                        className="p-3 rounded-[var(--radius-md)] text-white/50 hover:text-white hover:bg-white/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="Editar"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDelete(expense.id)}
                        className="p-3 rounded-[var(--radius-md)] text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="Apagar"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/40 uppercase tracking-wider">Início</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/40 uppercase tracking-wider">Comerciante</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/40 uppercase tracking-wider">Categoria</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-white/40 uppercase tracking-wider">Frequência</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-white/40 uppercase tracking-wider">Valor</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-white/40 uppercase tracking-wider">Eq. Mensal</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-white/40 uppercase tracking-wider">Estado</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-white/40 uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {despesasFixas.map((expense) => (
                    <tr key={expense.id} className={`hover:bg-white/5 ${!expense.active ? "opacity-50" : ""}`}>
                      <td className="px-4 py-3 text-sm text-white">{expense.start_date}{expense.end_date && <span className="text-white/40 ml-1">→ {expense.end_date}</span>}</td>
                      <td className="px-4 py-3 text-sm text-white font-medium">{expense.merchant}</td>
                      <td className="px-4 py-3 text-sm">
                        <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full badge-indigo">
                          {expense.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-white/50 capitalize">{frequencyLabels[expense.frequency]}</td>
                      <td className="px-4 py-3 text-sm text-white font-medium text-right">{formatCurrency(expense.amount)}</td>
                      <td className="px-4 py-3 text-sm text-white/50 text-right font-medium">{formatCurrency(getMonthlyEquivalent(expense.amount, expense.frequency))}</td>
                      <td className="px-4 py-3 text-center">
                        {expense.active ? (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-white/5 text-green-400">Ativa</span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-white/5 text-red-400">Inativa</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEdit(expense)}
                            className="p-3 rounded-[var(--radius-md)] text-white/50 hover:text-white hover:bg-white/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                            title="Editar"
                            aria-label="Editar"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDelete(expense.id)}
                            className="p-3 rounded-[var(--radius-md)] text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                            title="Apagar"
                            aria-label="Apagar"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-sm font-medium text-white">
                Total mensal normalizado: <span className="text-indigo-400">{formatCurrency(totalMensal)}</span>
              </p>
            </div>
          </>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 p-4">
          <div className="glass-card glass-neutral p-6 w-full max-w-md max-h-[90vh] overflow-y-auto" style={{borderRadius: '24px'}}>
            <h2 className="text-xl font-bold text-white mb-[var(--space-4)]">
              {editingId ? "Editar Despesa Fixa" : "Nova Despesa Fixa"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-[var(--space-4)] max-w-md">
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1">Comerciante / Descrição *</label>
                <input
                  type="text"
                  value={formData.merchant}
                  onChange={(e) => setFormData({ ...formData, merchant: e.target.value })}
                  placeholder="Ex: Netflix, Ginásio, Renda, Seguro"
                  className="glass-input w-full px-4 py-3"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-4)]">
                <div>
                  <label className="block text-sm font-medium text-white/60 mb-1">Valor (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                    className="glass-input w-full px-4 py-3"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/60 mb-1">Data de início *</label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    className="glass-input w-full px-4 py-3"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-4)]">
                <div>
                  <label className="block text-sm font-medium text-white/60 mb-1">Categoria *</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as RecurringExpenseCreate["category"] })}
                    className="glass-input w-full px-4 py-3"
                    required
                  >
                    {RECURRING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/60 mb-1">Frequência *</label>
                  <select
                    value={formData.frequency}
                    onChange={(e) => setFormData({ ...formData, frequency: e.target.value as RecurringExpenseCreate["frequency"] })}
                    className="glass-input w-full px-4 py-3"
                    required
                  >
                    {FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>{frequencyLabels[freq]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-white/60 mb-1">Data de fim (opcional)</label>
                <input
                  type="date"
                  value={formData.end_date || ""}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value || null })}
                  className="glass-input w-full px-4 py-3"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-white/60 mb-1">Notas</label>
                <textarea
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  placeholder="Observações opcionais..."
                  className="glass-input w-full px-4 py-3"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="active"
                  checked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="w-4 h-4 text-indigo-400 border-white/10 rounded focus:ring-indigo-400/50 bg-white/5"
                />
                <label htmlFor="active" className="text-sm text-white/60">Ativa</label>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={cancelForm}
                  className="glass-pill font-medium text-white/70"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="liquid-control"
                >
                  {editingId ? "Atualizar" : "Criar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
"use client";

import { useState, useEffect } from "react";
import { RecurringExpense, RecurringExpenseCreate, RecurringExpenseUpdate, RecurringExpenseSummary, obterDespesasFixas, criarDespesaFixa, atualizarDespesaFixa, apagarDespesaFixa, obterResumoDespesasFixas } from "@/lib/api";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";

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
    start_date: "",
    end_date: null,
    notes: "",
    active: true,
  });
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      start_date: new Date().toISOString().split("T")[0],
    }));
    setInitialized(true);
  }, []);

  const loadData = async () => {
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
  };

  useEffect(() => {
    loadData();
  }, []);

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
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary)]">Despesas Fixas / Recorrentes</h1>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="px-4 py-2 bg-[var(--color-accent)] text-[var(--color-base)] rounded-[var(--radius-lg)] font-medium hover:bg-[var(--color-accent-hover)] transition-colors w-full sm:w-auto"
        >
          + Nova Despesa Fixa
        </button>
      </div>

      {error && (
        <div className="bg-[var(--color-negative-muted)] border border-[var(--color-negative)] text-[var(--color-negative)] px-4 py-3 rounded-[var(--radius-lg)]" role="alert">
          {error}
        </div>
      )}

      {/* Summary Card */}
      {summary && (
        <div className="bg-[var(--color-surface)] rounded-[var(--radius-xl)] border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-[var(--space-card-padding)] py-[var(--space-3)] border-b border-[var(--border-hairline)] bg-[var(--color-base)]">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Resumo de Encargos Fixos</h2>
          </div>
          <div className="p-[var(--space-card-padding)] sm:p-[var(--space-card-padding-lg)] grid grid-cols-2 sm:grid-cols-4 gap-[var(--space-section-gap)]">
            <div className="bg-[var(--color-accent-muted)] rounded-[var(--radius-lg)] p-4">
              <p className="text-xs font-medium text-[var(--color-accent)] uppercase tracking-wider">Mensal (normalizado)</p>
              <p className="text-2xl sm:text-3xl font-bold text-[var(--color-accent)] mt-1">{formatCurrency(summary.total_mensal)}</p>
            </div>
            <div className="bg-[var(--color-warning-muted)] rounded-[var(--radius-lg)] p-4">
              <p className="text-xs font-medium text-[var(--color-warning)] uppercase tracking-wider">Anual (normalizado)</p>
              <p className="text-2xl sm:text-3xl font-bold text-[var(--color-warning)] mt-1">{formatCurrency(summary.total_anual)}</p>
            </div>
            <div className="bg-[var(--color-positive-muted)] rounded-[var(--radius-lg)] p-4">
              <p className="text-xs font-medium text-[var(--color-positive)] uppercase tracking-wider">Despesas Ativas</p>
              <p className="text-2xl sm:text-3xl font-bold text-[var(--color-positive)] mt-1">{summary.count_ativas}</p>
            </div>
            <div className="bg-[var(--color-accent-muted)] rounded-[var(--radius-lg)] p-4">
              <p className="text-xs font-medium text-[var(--color-accent)] uppercase tracking-wider">Por Frequência</p>
              <div className="mt-1 space-y-1 text-sm">
                {Object.entries(summary.por_frequencia).map(([freq, value]) => (
                  <div key={freq} className="flex justify-between">
                    <span className="text-[var(--color-text-tertiary)] capitalize">{frequencyLabels[freq] || freq}</span>
                    <span className="font-medium text-[var(--color-text-primary)]">{formatCurrencyCompact(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-[var(--color-surface)] rounded-[var(--radius-xl)] border border-[var(--border-hairline)] overflow-hidden">
        {loading ? (
          <div className="p-[var(--space-card-padding-lg)] text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-accent)]"></div>
            <p className="text-[var(--color-text-tertiary)] mt-[var(--space-3)]">A carregar...</p>
          </div>
        ) : despesasFixas.length === 0 ? (
          <div className="p-[var(--space-card-padding-lg)] sm:p-[var(--space-6)] text-center">
            <svg className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-[var(--color-text-tertiary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            <h3 className="mt-2 text-lg sm:text-xl text-[var(--color-text-primary)]">Sem despesas fixas registadas</h3>
            <p className="text-[var(--color-text-tertiary)] mt-1">Adicione a sua primeira despesa recorrente para começar a acompanhar</p>
            <button
              onClick={() => { resetForm(); setShowForm(true); }}
              className="mt-4 px-4 py-2 bg-[var(--color-accent)] text-[var(--color-base)] rounded-[var(--radius-lg)] font-medium hover:bg-[var(--color-accent-hover)]"
            >
              Adicionar Despesa Fixa
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Cards View */}
            <div className="sm:hidden divide-y divide-[var(--border-hairline)]">
              {despesasFixas.map((expense) => (
                <div key={expense.id} className="p-[var(--space-card-padding)] hover:bg-[var(--border-hover)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-[var(--color-text-primary)] truncate">{expense.merchant}</span>
                        <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--color-accent-muted)] text-[var(--color-accent)] flex-shrink-0">
                          {expense.category}
                        </span>
                        <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--border-hover)] text-[var(--color-text-secondary)] flex-shrink-0">
                          {frequencyLabels[expense.frequency]}
                        </span>
                        {!expense.active && (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--color-negative-muted)] text-[var(--color-negative)] flex-shrink-0">
                            Inativa
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[var(--color-text-tertiary)] mt-1">Início: {expense.start_date} {expense.end_date ? `· Fim: ${expense.end_date}` : ""}</p>
                      {expense.notes && <p className="text-sm text-[var(--color-text-tertiary)] mt-1 truncate">{expense.notes}</p>}
                      <p className="text-xs text-[var(--color-text-tertiary)] mt-1">Equiv. mensal: {formatCurrency(getMonthlyEquivalent(expense.amount, expense.frequency))}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-medium text-[var(--color-text-primary)] whitespace-nowrap">{formatCurrency(expense.amount)}</span>
                      <button
                        onClick={() => handleEdit(expense)}
                        className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="Editar"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDelete(expense.id)}
                        className="p-3 rounded-[var(--radius-md)] text-[var(--color-negative)] hover:text-[var(--color-negative-hover)] hover:bg-[var(--color-negative-muted)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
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
                <thead className="bg-[var(--color-base)]">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Início</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Comerciante</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Categoria</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Frequência</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Valor</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Eq. Mensal</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Estado</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {despesasFixas.map((expense) => (
                    <tr key={expense.id} className={`hover:bg-[var(--border-hover)] ${!expense.active ? "opacity-50" : ""}`}>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-primary)]">{expense.start_date}{expense.end_date && <span className="text-[var(--color-text-tertiary)] ml-1">→ {expense.end_date}</span>}</td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-primary)] font-medium">{expense.merchant}</td>
                      <td className="px-4 py-3 text-sm">
                        <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-[var(--color-accent-muted)] text-[var(--color-accent)]">
                          {expense.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-tertiary)] capitalize">{frequencyLabels[expense.frequency]}</td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-primary)] font-medium text-right">{formatCurrency(expense.amount)}</td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-tertiary)] text-right font-medium">{formatCurrency(getMonthlyEquivalent(expense.amount, expense.frequency))}</td>
                      <td className="px-4 py-3 text-center">
                        {expense.active ? (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--color-positive-muted)] text-[var(--color-positive)]">Ativa</span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--color-negative-muted)] text-[var(--color-negative)]">Inativa</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEdit(expense)}
                            className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                            title="Editar"
                            aria-label="Editar"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDelete(expense.id)}
                            className="p-3 rounded-[var(--radius-md)] text-[var(--color-negative)] hover:text-[var(--color-negative-hover)] hover:bg-[var(--color-negative-muted)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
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

            <div className="px-[var(--space-card-padding)] py-[var(--space-3)] border-t border-[var(--border-hairline)] bg-[var(--color-base)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                Total mensal normalizado: <span className="text-[var(--color-accent)]">{formatCurrency(totalMensal)}</span>
              </p>
            </div>
          </>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[var(--color-elevated)] rounded-[var(--radius-xl)] p-[var(--space-card-padding-lg)] w-full max-w-md max-h-[90vh] overflow-y-auto shadow-[var(--shadow-xl)]">
            <h2 className="text-xl font-bold text-[var(--color-text-primary)] mb-[var(--space-4)]">
              {editingId ? "Editar Despesa Fixa" : "Nova Despesa Fixa"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-[var(--space-4)] max-w-md">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Comerciante / Descrição *</label>
                <input
                  type="text"
                  value={formData.merchant}
                  onChange={(e) => setFormData({ ...formData, merchant: e.target.value })}
                  placeholder="Ex: Netflix, Ginásio, Renda, Seguro"
                  className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-4)]">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Valor (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Data de início *</label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-4)]">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Categoria *</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as RecurringExpenseCreate["category"] })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  >
                    {RECURRING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Frequência *</label>
                  <select
                    value={formData.frequency}
                    onChange={(e) => setFormData({ ...formData, frequency: e.target.value as RecurringExpenseCreate["frequency"] })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  >
                    {FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>{frequencyLabels[freq]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Data de fim (opcional)</label>
                <input
                  type="date"
                  value={formData.end_date || ""}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value || null })}
                  className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Notas</label>
                <textarea
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  placeholder="Observações opcionais..."
                  className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="active"
                  checked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="w-4 h-4 text-[var(--color-accent)] border-[var(--border-input)] rounded focus:ring-[var(--border-focus)]"
                />
                <label htmlFor="active" className="text-sm text-[var(--color-text-secondary)]">Ativa</label>
              </div>

              <div className="flex justify-end gap-3 pt-[var(--space-4)]">
                <button
                  type="button"
                  onClick={cancelForm}
                  className="px-4 py-2 border border-[var(--border-hairline)] text-[var(--color-text-secondary)] rounded-[var(--radius-md)] hover:bg-[var(--border-hover)] transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[var(--color-accent)] text-[var(--color-base)] rounded-[var(--radius-md)] hover:bg-[var(--color-accent-hover)] transition-colors"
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
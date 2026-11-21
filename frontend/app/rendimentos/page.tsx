"use client";

import { useState, useEffect } from "react";
import { Income, Periodo, obterRendimentos, criarRendimento, atualizarRendimento, apagarRendimento, obterContas, Account } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import AccountSelector from "@/components/AccountSelector";

const INCOME_CATEGORIES = ["Salário", "Freelance", "Investimentos", "Rendas", "Outros"] as const;
const FREQUENCIES = ["mensal", "anual", "pontual"] as const;

export default function RendimentosPage() {
  const [rendimentos, setRendimentos] = useState<Income[]>([]);
  const [periodo, setPeriodo] = useState<Periodo>("mensal");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contas, setContas] = useState<Account[]>([]);
  const [formData, setFormData] = useState<Omit<Income, "id" | "created_at">>({
    source: "",
    amount: 0,
    currency: "EUR",
    frequency: "mensal",
    income_date: "",
    category: "Salário",
    notes: "",
    account_id: null,
  });
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      income_date: new Date().toISOString().split("T")[0],
    }));
    setInitialized(true);
  }, []);

  const loadRendimentos = async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, contasData] = await Promise.all([
        obterRendimentos(periodo),
        obterContas(),
      ]);
      setRendimentos(data);
      setContas(contasData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar rendimentos");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRendimentos();
  }, [periodo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await atualizarRendimento(editingId, formData);
      } else {
        await criarRendimento(formData);
      }
      setShowForm(false);
      setEditingId(null);
      resetForm();
      loadRendimentos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao guardar");
    }
  };

  const handleEdit = (income: Income) => {
    setEditingId(income.id);
    setFormData({
      source: income.source,
      amount: income.amount,
      currency: income.currency,
      frequency: income.frequency,
      income_date: income.income_date,
      category: income.category,
      notes: income.notes || "",
      account_id: income.account_id,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem a certeza que quer apagar este rendimento?")) return;
    try {
      await apagarRendimento(id);
      loadRendimentos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar");
    }
  };

  const resetForm = () => {
    setFormData({
      source: "",
      amount: 0,
      currency: "EUR",
      frequency: "mensal",
      income_date: new Date().toISOString().split("T")[0],
      category: "Salário",
      notes: "",
      account_id: null,
    });
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    resetForm();
  };

  const total = rendimentos.reduce((sum, r) => sum + r.amount, 0);

  const frequencyLabels: Record<string, string> = {
    mensal: "Mensal",
    anual: "Anual",
    pontual: "Pontual",
  };

  function getAccountName(accountId: string | null): string {
    if (!accountId) return "💵 Dinheiro";
    const conta = contas.find(c => c.id === accountId);
    return conta ? conta.name : "Conta desconhecida";
  }

  return (
    <div className="space-y-[var(--space-section-gap-lg)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary)]">Rendimentos</h1>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="px-4 py-2 bg-[var(--color-positive)] text-[var(--color-base)] rounded-[var(--radius-lg)] font-medium hover:bg-[var(--color-positive-hover)] transition-colors w-full sm:w-auto"
        >
          + Novo Rendimento
        </button>
      </div>

      {error && (
        <div className="bg-[var(--color-negative-muted)] border border-[var(--color-negative)] text-[var(--color-negative)] px-4 py-3 rounded-[var(--radius-lg)]" role="alert">
          {error}
        </div>
      )}

      <div className="bg-[var(--color-surface)] rounded-[var(--radius-xl)] border border-[var(--border-hairline)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--color-base)]">
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value as Periodo)}
            className="text-sm border border-[var(--border-input)] rounded-[var(--radius-md)] px-2 py-1 bg-[var(--color-surface)] w-full sm:w-auto text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
          >
            <option value="semanal">Semanal (7 dias)</option>
            <option value="mensal">Mensal (30 dias)</option>
            <option value="bimestral">Bimestral (60 dias)</option>
            <option value="trimestral">Trimestral (90 dias)</option>
            <option value="semestral">Semestral (180 dias)</option>
            <option value="anual">Anual (365 dias)</option>
            <option value="todo">Todo o histórico</option>
          </select>
        </div>

        {loading ? (
          <div className="p-[var(--space-card-padding-lg)] text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-positive)]"></div>
            <p className="text-[var(--color-text-tertiary)] mt-[var(--space-3)]">A carregar...</p>
          </div>
        ) : rendimentos.length === 0 ? (
          <div className="p-[var(--space-card-padding-lg)] sm:p-[var(--space-6)] text-center">
            <svg className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-[var(--color-text-tertiary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h3 className="mt-2 text-lg sm:text-xl text-[var(--color-text-primary)]">Sem rendimentos registados</h3>
            <p className="text-[var(--color-text-tertiary)] mt-1">Adicione o seu primeiro rendimento para começar a acompanhar</p>
            <button
              onClick={() => { resetForm(); setShowForm(true); }}
              className="mt-4 px-4 py-2 bg-[var(--color-positive)] text-[var(--color-base)] rounded-[var(--radius-lg)] font-medium hover:bg-[var(--color-positive-hover)]"
            >
              Adicionar Rendimento
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Cards View */}
            <div className="sm:hidden divide-y divide-[var(--border-hairline)]">
              {rendimentos.map((income) => (
                <div key={income.id} className="p-[var(--space-card-padding)] hover:bg-[var(--border-hover)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-[var(--color-text-primary)] truncate">{income.source}</span>
                        <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--color-accent-muted)] text-[var(--color-accent)] flex-shrink-0">
                          {income.category}
                        </span>
                        <span className="inline-flex px-2 py-0.5 text-xs font-medium rounded-full bg-[var(--border-hover)] text-[var(--color-text-secondary)] flex-shrink-0">
                          {frequencyLabels[income.frequency]}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--color-text-tertiary)] mt-1 flex items-center gap-2 flex-wrap">
                        <span>{income.income_date}</span>
                        <span className="text-[var(--color-text-tertiary)]">{getAccountName(income.account_id)}</span>
                      </p>
                      {income.notes && <p className="text-sm text-[var(--color-text-tertiary)] mt-1 truncate">{income.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-medium text-[var(--color-positive)] whitespace-nowrap">{formatCurrency(income.amount)}</span>
                      <button
                        onClick={() => handleEdit(income)}
                        className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="Editar"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDelete(income.id)}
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
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Data</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Fonte</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Categoria</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Frequência</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Conta</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Valor</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-[var(--color-text-tertiary)] uppercase tracking-wider">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {rendimentos.map((income) => (
                    <tr key={income.id} className="hover:bg-[var(--border-hover)]">
                      <td className="px-4 py-3 text-sm text-[var(--color-text-primary)]">{income.income_date}</td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-primary)]">{income.source}</td>
                      <td className="px-4 py-3 text-sm">
                        <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-[var(--color-accent-muted)] text-[var(--color-accent)]">
                          {income.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-tertiary)] capitalize">{frequencyLabels[income.frequency]}</td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-tertiary)] hidden md:table-cell">{getAccountName(income.account_id)}</td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-primary)] font-medium text-right text-[var(--color-positive)]">
                        {formatCurrency(income.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEdit(income)}
                            className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                            title="Editar"
                            aria-label="Editar"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDelete(income.id)}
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

            <div className="px-[var(--space-card-padding)] py-[var(--space-3)] border-t border-[var(--border-hairline)] bg-[var(--color-base)] flex justify-end">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                Total: <span className="text-[var(--color-positive)]">{formatCurrency(total)}</span>
              </p>
            </div>
          </>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[var(--color-elevated)] rounded-[var(--radius-xl)] p-[var(--space-card-padding-lg)] w-full max-w-md max-h-[90vh] overflow-y-auto shadow-[var(--shadow-xl)]">
            <h2 className="text-xl font-bold text-[var(--color-text-primary)] mb-[var(--space-4)]">
              {editingId ? "Editar Rendimento" : "Novo Rendimento"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-[var(--space-4)] max-w-md">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Fonte *</label>
                <input
                  type="text"
                  value={formData.source}
                  onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                  placeholder="Ex: Empresa XYZ, Cliente ABC"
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
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Data *</label>
                  <input
                    type="date"
                    value={formData.income_date}
                    onChange={(e) => setFormData({ ...formData, income_date: e.target.value })}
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
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as Income["category"] })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  >
                    {INCOME_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Frequência *</label>
                  <select
                    value={formData.frequency}
                    onChange={(e) => setFormData({ ...formData, frequency: e.target.value as Income["frequency"] })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  >
                    {FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>{freq.charAt(0).toUpperCase() + freq.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <AccountSelector
                contas={contas}
                value={formData.account_id}
                onChange={(accountId) => setFormData({ ...formData, account_id: accountId })}
                label="Conta (opcional)"
              />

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
                  className="px-4 py-2 bg-[var(--color-positive)] text-[var(--color-base)] rounded-[var(--radius-md)] hover:bg-[var(--color-positive-hover)] transition-colors"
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
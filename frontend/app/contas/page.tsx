"use client";

import { useState, useEffect } from "react";
import { Account, obterContas, criarConta, atualizarConta, apagarConta, obterResumoContas, AccountSummary } from "@/lib/api";
import NetWorthCard from "@/components/NetWorthCard";
import { formatCurrency, formatCurrencyCompact } from "@/lib/format";

const ACCOUNT_TYPES = ["corrente", "poupanca", "investimento", "credito"] as const;

const typeLabels: Record<Account["type"], string> = {
  corrente: "Corrente",
  poupanca: "Poupança",
  investimento: "Investimento",
  credito: "Crédito",
};

const getTypeColor = (type: Account["type"]) => {
  switch (type) {
    case "corrente": return "bg-[var(--color-accent-muted)] text-[var(--color-accent)]";
    case "poupanca": return "bg-[var(--color-positive-muted)] text-[var(--color-positive)]";
    case "investimento": return "bg-[var(--color-warning-muted)] text-[var(--color-warning)]";
    case "credito": return "bg-[var(--color-negative-muted)] text-[var(--color-negative)]";
  }
};

const getTypeIcon = (type: Account["type"]) => {
  switch (type) {
    case "corrente":
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      );
    case "poupanca":
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case "investimento":
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      );
    case "credito":
      return (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      );
  }
};

export default function ContasPage() {
  const [contas, setContas] = useState<Account[]>([]);
  const [summary, setSummary] = useState<AccountSummary>({
    contas: [],
    total_ativos: 0,
    total_passivos: 0,
    patrimonio_liquido: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Omit<Account, "id" | "updated_at" | "saldo_atual">>({
    name: "",
    type: "corrente",
    balance_inicial: 0,
    currency: "EUR",
    is_asset: true,
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [contasData, summaryData] = await Promise.all([
        obterContas(),
        obterResumoContas(),
      ]);
      setContas(contasData);
      setSummary(summaryData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar contas");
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
        await atualizarConta(editingId, formData);
      } else {
        await criarConta(formData);
      }
      setShowForm(false);
      setEditingId(null);
      resetForm();
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao guardar");
    }
  };

  const handleEdit = (conta: Account) => {
    setEditingId(conta.id);
    setFormData({
      name: conta.name,
      type: conta.type,
      balance_inicial: conta.balance_inicial,
      currency: conta.currency,
      is_asset: conta.is_asset,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem a certeza que quer apagar esta conta?")) return;
    try {
      await apagarConta(id);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar");
    }
  };

  const resetForm = () => {
    setFormData({
      name: "",
      type: "corrente",
      balance_inicial: 0,
      currency: "EUR",
      is_asset: true,
    });
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    resetForm();
  };

  return (
    <div className="space-y-[var(--space-section-gap-lg)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary)]">Contas e Poupanças</h1>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="px-4 py-2 bg-[var(--color-accent)] text-[var(--color-base)] rounded-[var(--radius-lg)] font-medium hover:bg-[var(--color-accent-hover)] transition-colors w-full sm:w-auto"
        >
          + Nova Conta
        </button>
      </div>

      {error && (
        <div className="bg-[var(--color-negative-muted)] border border-[var(--color-negative)] text-[var(--color-negative)] px-4 py-3 rounded-[var(--radius-lg)]" role="alert">
          {error}
        </div>
      )}

      {/* Património Líquido Card */}
      <NetWorthCard data={summary} />

      {/* Lista de Contas */}
      <div className="bg-[var(--color-surface)] rounded-[var(--radius-xl)] border border-[var(--border-hairline)] overflow-hidden">
        {loading ? (
          <div className="p-[var(--space-card-padding-lg)] text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-accent)]"></div>
            <p className="text-[var(--color-text-tertiary)] mt-2">A carregar...</p>
          </div>
        ) : contas.length === 0 ? (
          <div className="p-[var(--space-card-padding-lg)] sm:p-[var(--space-6)] text-center">
            <svg className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-[var(--color-text-tertiary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
            <h3 className="mt-[var(--space-3)] text-lg sm:text-xl text-[var(--color-text-primary)]">Sem contas registadas</h3>
            <p className="text-[var(--color-text-tertiary)] mt-[var(--space-2)]">Adicione a sua primeira conta para acompanhar o património</p>
            <button
              onClick={() => { resetForm(); setShowForm(true); }}
              className="mt-[var(--space-4)] px-4 py-2 bg-[var(--color-accent)] text-[var(--color-base)] rounded-[var(--radius-lg)] font-medium hover:bg-[var(--color-accent-hover)]"
            >
              Adicionar Conta
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--space-section-gap)] p-[var(--space-card-padding)] sm:p-[var(--space-card-padding-lg)]">
            {contas.map((conta) => (
              <div
                key={conta.id}
                className={`p-[var(--space-card-padding)] sm:p-[var(--space-card-padding-lg)] rounded-[var(--radius-xl)] border border-[var(--border-hairline)] transition-shadow hover:shadow-[var(--shadow-md)] min-w-0 ${
                  conta.is_asset ? "bg-[var(--color-positive-muted)]" : "bg-[var(--color-negative-muted)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={`p-2 rounded-[var(--radius-lg)] flex-shrink-0 ${getTypeColor(conta.type)}`}>
                      {getTypeIcon(conta.type)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[var(--color-text-primary)] truncate">{conta.name}</h3>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${getTypeColor(conta.type)} flex-shrink-0`}>
                        {typeLabels[conta.type]}
                        {!conta.is_asset && " (Passivo)"}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button
                      onClick={() => handleEdit(conta)}
                      className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="Editar"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDelete(conta.id)}
                      className="p-3 rounded-[var(--radius-md)] text-[var(--color-negative)] hover:text-[var(--color-negative-hover)] hover:bg-[var(--color-negative-muted)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="Apagar"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[var(--color-text-tertiary)]">Saldo inicial</span>
                    <span
                      className={`text-sm font-medium tabular-nums ${
                        conta.is_asset ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"
                      }`}
                      title={formatCurrency(conta.balance_inicial)}
                    >
                      {conta.is_asset ? "+" : "−"}{formatCurrencyCompact(conta.balance_inicial)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[var(--color-text-tertiary)]">Saldo atual</span>
                    <span
                      className={`text-xl sm:text-2xl font-bold tabular-nums truncate ${
                        conta.is_asset ? "text-[var(--color-positive)]" : "text-[var(--color-negative)]"
                      }`}
                      title={formatCurrency(conta.saldo_atual)}
                    >
                      {conta.is_asset ? "+" : "−"}{formatCurrencyCompact(conta.saldo_atual)}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-[var(--color-text-tertiary)] truncate">
                  Atualizado em {new Date(conta.updated_at).toLocaleDateString("pt-PT")}
                </div>
                <div className="text-xs text-[var(--color-text-tertiary)] italic">
                  Saldo atual = inicial + rendimentos − despesas
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[var(--color-elevated)] rounded-[var(--radius-xl)] p-[var(--space-card-padding-lg)] w-full max-w-md max-h-[90vh] overflow-y-auto shadow-[var(--shadow-xl)]">
            <h2 className="text-xl font-bold text-[var(--color-text-primary)] mb-[var(--space-4)]">
              {editingId ? "Editar Conta" : "Nova Conta"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-[var(--space-4)] max-w-md">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Nome *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ex: Conta Corrente, Poupança, Cartão Visa"
                  className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-4)]">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Tipo *</label>
                  <select
                    value={formData.type}
                    onChange={(e) => {
                      const type = e.target.value as Account["type"];
                      setFormData({
                        ...formData,
                        type,
                        is_asset: type !== "credito",
                      });
                    }}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  >
                    {ACCOUNT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {typeLabels[type]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">É ativo? *</label>
                  <select
                    value={formData.is_asset.toString()}
                    onChange={(e) => setFormData({ ...formData, is_asset: e.target.value === "true" })}
                    className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                    required
                  >
                    <option value="true">Sim (Ativo)</option>
                    <option value="false">Não (Passivo/Dívida)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">Saldo inicial (€) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.balance_inicial}
                  onChange={(e) => setFormData({ ...formData, balance_inicial: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
                  required
                />
                <p className="text-xs text-[var(--color-text-tertiary)] mt-1">
                  O saldo atual é calculado automaticamente a partir das transações associadas a esta conta.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4">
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
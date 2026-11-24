"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatCurrency } from "@/lib/format";
import { Expense, Account, exportarDespesasCSV } from "@/lib/api";
import { GlassButton } from "@/components/ui";

const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  Alimentação: { bg: "bg-[var(--color-warning-muted)]", text: "text-[var(--color-warning)]" },
  Transporte: { bg: "bg-[var(--color-accent-muted)]", text: "text-[var(--color-accent)]" },
  Saúde: { bg: "bg-[var(--color-negative-muted)]", text: "text-[var(--color-negative)]" },
  Lazer: { bg: "bg-[var(--color-accent-muted)]", text: "text-[var(--color-accent)]" },
  Casa: { bg: "bg-[var(--color-warning-muted)]", text: "text-[var(--color-warning)]" },
  Compras: { bg: "bg-[var(--color-negative-muted)]", text: "text-[var(--color-negative)]" },
  Outros: { bg: "bg-[var(--border-hover)]", text: "text-[var(--color-text-secondary)]" },
};

interface ExpenseTableProps {
  expenses: Expense[];
  loading: boolean;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
  contas: Account[];
  filtros?: {
    categoria?: string;
    periodo?: string;
    search?: string;
    source?: string;
    account_id?: string;
  };
}

function getAccountName(contas: Account[], accountId: string | null): string {
  if (!accountId) return "💵 Dinheiro";
  const conta = contas.find(c => c.id === accountId);
  return conta ? conta.name : "Conta desconhecida";
}

export default function ExpenseTable({ expenses, loading, onEdit, onDelete, contas, filtros }: ExpenseTableProps) {
  const [exportLoading, setExportLoading] = useState(false);

  async function handleExportCSV() {
    setExportLoading(true);
    try {
      // Cast filtros to ExpenseFilters, handling periodo type mismatch
      const exportFilters = filtros ? {
        ...filtros,
        periodo: filtros.periodo as "semanal" | "mensal" | "bimestral" | "trimestral" | "semestral" | "anual" | "todo" | undefined
      } : {};
      const blob = await exportarDespesasCSV(exportFilters);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `despesas-${format(new Date(), "yyyy-MM-dd")}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error("Erro ao exportar CSV:", err);
      alert("Erro ao exportar CSV. Tenta novamente.");
    } finally {
      setExportLoading(false);
    }
  }

  // Skeleton rows
  const skeletons = Array.from({ length: 5 });

  if (loading) {
    return (
      <div className="liquid-card p-4" role="status" aria-label="A carregar despesas">
        <div className="space-y-3">
          {skeletons.map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="flex items-center gap-4 p-4 bg-white/5 rounded-[var(--radius-lg)]">
                <div className="h-4 w-24 bg-[var(--border-hover)] rounded" />
                <div className="flex-1 h-4 bg-[var(--border-hover)] rounded" />
                <div className="h-4 w-24 bg-[var(--border-hover)] rounded" />
                <div className="h-4 w-20 bg-[var(--border-hover)] rounded text-right" />
                <div className="h-4 w-20 bg-[var(--border-hover)] rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (expenses.length === 0) {
    return (
      <div className="liquid-card p-12 text-center">
        <svg className="mx-auto h-12 w-12 text-[var(--color-text-tertiary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
        <h3 className="mt-4 text-lg font-medium text-[var(--color-text-primary)]">Ainda não tens despesas</h3>
        <p className="mt-2 text-[var(--color-text-tertiary)]">Regista a tua primeira despesa na página <Link href="/" className="text-[var(--color-accent)] hover:underline">Registar</Link>.</p>
      </div>
    );
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="liquid-card hidden md:block w-full overflow-x-auto" style={{ contain: 'paint' }}>
        <div className="p-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <h2 className="text-lg font-medium text-white">Despesas</h2>
          <GlassButton onClick={handleExportCSV} disabled={exportLoading} className="liquid-control">
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {exportLoading ? "A exportar..." : "Exportar CSV"}
          </GlassButton>
        </div>
        <div className="p-4">
          <table className="w-full min-w-[800px]" role="table">
          <caption className="sr-only">Lista de despesas com data, merchant, categoria, conta, valor e ações</caption>
          <colgroup>
            <col style={{ width: '90px' }} />
            <col style={{ width: '*' }} />
            <col style={{ width: '110px' }} />
            <col style={{ width: '130px' }} />
            <col style={{ width: '100px' }} />
            <col style={{ width: '90px' }} />
          </colgroup>
          <thead>
            <tr className="border-b border-[var(--border-hairline)]">
              <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">Data</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">Merchant</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">Categoria</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">Conta</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">Valor</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wider">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {expenses.map((expense) => {
              const catColors = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS.Outros;
              return (
                <tr key={expense.id} className="hover:bg-white/5">
                  <td className="px-4 py-3 text-sm text-[var(--color-text-primary)] whitespace-nowrap">
                    {format(new Date(expense.expense_date), "dd/MM/yyyy", { locale: ptBR })}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-[var(--color-text-primary)] max-w-xs truncate relative">
                    {expense.merchant}
                    {expense.notes && (
                      <span className="ml-2 inline-flex items-center justify-center w-5 h-5 text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)] cursor-help"
                            title={expense.notes.length > 100 ? expense.notes.substring(0, 100) + "..." : expense.notes}
                            aria-label={`Nota: ${expense.notes}`}>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${catColors.bg} ${catColors.text} whitespace-nowrap`}>
                      {expense.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-[var(--color-text-tertiary)] hidden sm:table-cell truncate max-w-[120px]">
                    {getAccountName(contas, expense.account_id)}
                  </td>
                  <td className="px-4 py-3 text-sm font-mono text-[var(--color-text-primary)] text-right whitespace-nowrap">
                    {formatCurrency(expense.amount)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => onEdit(expense)}
                        className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label={`Editar despesa ${expense.merchant}`}
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => onDelete(expense)}
                        className="p-3 rounded-[var(--radius-md)] text-[var(--color-negative)] hover:text-[var(--color-negative-hover)] hover:bg-[var(--color-negative-muted)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label={`Apagar despesa ${expense.merchant}`}
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-[var(--space-3)]">
        {expenses.map((expense) => {
          const catColors = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS.Outros;
          return (
            <div key={expense.id} className="liquid-card p-[var(--space-card-padding)]">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-[var(--color-text-primary)] truncate">{expense.merchant}</span>
                    {expense.notes && (
                      <span className="inline-flex items-center justify-center w-5 h-5 text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)] cursor-help"
                            title={expense.notes.length > 100 ? expense.notes.substring(0, 100) + "..." : expense.notes}
                            aria-label={`Nota: ${expense.notes}`}>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </span>
                    )}
                    <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${catColors.bg} ${catColors.text} whitespace-nowrap`}>
                      {expense.category}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-[var(--color-text-tertiary)] flex items-center gap-2 flex-wrap">
                    <span>{format(new Date(expense.expense_date), "dd/MM/yyyy", { locale: ptBR })}</span>
                    <span className="text-[var(--color-text-tertiary)]">{getAccountName(contas, expense.account_id)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-[var(--space-3)] shrink-0">
                  <span className="font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                    {formatCurrency(expense.amount)}
                  </span>
                  <div className="flex items-center gap-[var(--space-2)]">
                    <button
                      onClick={() => onEdit(expense)}
                      className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label={`Editar despesa ${expense.merchant}`}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => onDelete(expense)}
                      className="p-3 rounded-[var(--radius-md)] text-[var(--color-negative)] hover:text-[var(--color-negative-hover)] hover:bg-[var(--color-negative-muted)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label={`Apagar despesa ${expense.merchant}`}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
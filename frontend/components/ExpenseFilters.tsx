"use client";

import { useEffect, useRef, useState } from "react";
import { Periodo, ExpenseFilters as ExpenseFiltersType } from "@/lib/api";

const CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"];

const PERIODS: { value: Periodo; label: string }[] = [
  { value: "semanal", label: "Semanal" },
  { value: "mensal", label: "Mensal" },
  { value: "bimestral", label: "Bimestral" },
  { value: "trimestral", label: "Trimestral" },
  { value: "semestral", label: "Semestral" },
  { value: "anual", label: "Anual" },
  { value: "todo", label: "Todo o histórico" },
];

interface ExpenseFiltersProps {
  filtros: ExpenseFiltersType;
  onChange: (novosFiltros: { categoria: string; periodo: Periodo; search: string }) => void;
}

export default function ExpenseFilters({ filtros, onChange }: ExpenseFiltersProps) {
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [localSearch, setLocalSearch] = useState(filtros.search || "");

  // Debounce search input
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      onChange({
        categoria: filtros.categoria || "",
        periodo: filtros.periodo || "mensal",
        search: localSearch,
      });
    }, 300);
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [localSearch, filtros, onChange]);

  const hasActiveFilters = (filtros.categoria || "") !== "" || (filtros.periodo || "mensal") !== "mensal" || localSearch !== "";

  const handleClear = () => {
    setLocalSearch("");
    onChange({ categoria: "", periodo: "mensal", search: "" });
  };

  return (
    <div className="bg-[var(--color-surface)] rounded-[var(--radius-xl)] border border-[var(--border-hairline)] p-[var(--space-card-padding)] space-y-[var(--space-section-gap)]">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Filtros</h2>
        {hasActiveFilters && (
          <button
            onClick={handleClear}
            className="text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] font-medium"
          >
            Limpar filtros
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--space-section-gap)]">
        {/* Pesquisa por merchant */}
        <div className="lg:col-span-2">
          <label htmlFor="search" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Pesquisar por merchant
          </label>
          <input
            id="search"
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Ex: starbucks, uber, supermercado..."
            className="w-full max-w-[320px] px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
          />
        </div>

        {/* Categoria */}
        <div>
          <label htmlFor="categoria" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Categoria
          </label>
          <select
            id="categoria"
            value={filtros.categoria || ""}
            onChange={(e) => onChange({ categoria: e.target.value, periodo: filtros.periodo || "mensal", search: localSearch })}
            className="w-full max-w-[200px] px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
          >
            <option value="">Todas</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        {/* Período */}
        <div>
          <label htmlFor="periodo" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
            Período
          </label>
          <select
            id="periodo"
            value={filtros.periodo || "mensal"}
            onChange={(e) => onChange({ categoria: filtros.categoria || "", periodo: e.target.value as Periodo, search: localSearch })}
            className="w-full max-w-[200px] px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent"
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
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
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Filtros</h2>
        {hasActiveFilters && (
          <button
            onClick={handleClear}
            className="text-sm text-blue-600 hover:text-blue-500 font-medium"
          >
            Limpar filtros
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pesquisa por merchant */}
        <div className="lg:col-span-2">
          <label htmlFor="search" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Pesquisar por merchant
          </label>
          <input
            id="search"
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Ex: starbucks, uber, supermercado..."
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Categoria */}
        <div>
          <label htmlFor="categoria" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Categoria
          </label>
          <select
            id="categoria"
            value={filtros.categoria || ""}
            onChange={(e) => onChange({ categoria: e.target.value, periodo: filtros.periodo || "mensal", search: localSearch })}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">Todas</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        {/* Período */}
        <div>
          <label htmlFor="periodo" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Período
          </label>
          <select
            id="periodo"
            value={filtros.periodo || "mensal"}
            onChange={(e) => onChange({ categoria: filtros.categoria || "", periodo: e.target.value as Periodo, search: localSearch })}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
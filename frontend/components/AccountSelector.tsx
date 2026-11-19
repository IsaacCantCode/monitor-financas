"use client";

import { Account } from "@/lib/api";

interface AccountSelectorProps {
  value: string | null;
  onChange: (accountId: string | null) => void;
  contas: Account[];
  label?: string;
  disabled?: boolean;
}

export default function AccountSelector({
  value,
  onChange,
  contas,
  label = "Conta",
  disabled = false,
}: AccountSelectorProps) {
  return (
    <div>
      <label htmlFor="account_id" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
        {label}
      </label>
      <select
        id="account_id"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        disabled={disabled}
        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <option value="">💵 Dinheiro (sem conta)</option>
        {contas.map((conta) => (
          <option key={conta.id} value={conta.id}>
            {conta.name} ({conta.type}) — {conta.saldo_atual?.toLocaleString("pt-PT", { minimumFractionDigits: 2 })}€
          </option>
        ))}
      </select>
    </div>
  );
}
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
      <label htmlFor="account_id" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-1">
        {label}
      </label>
      <select
        id="account_id"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        disabled={disabled}
        className="w-full px-3 py-2 border border-[var(--border-input)] rounded-[var(--radius-md)] bg-[var(--color-base)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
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
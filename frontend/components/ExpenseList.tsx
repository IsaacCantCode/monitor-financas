import { Expense } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

type Props = { expenses: Expense[] };

export default function ExpenseList({ expenses }: Props) {
  if (expenses.length === 0) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">Ainda não há despesas registadas.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]">
      <table className="min-w-full text-sm" role="table">
        <thead className="bg-[var(--color-base)] text-left">
          <tr>
            <th className="px-3 py-2 text-[var(--color-text-secondary)]">Data</th>
            <th className="px-3 py-2 text-[var(--color-text-secondary)]">Comerciante</th>
            <th className="px-3 py-2 text-[var(--color-text-secondary)]">Categoria</th>
            <th className="px-3 py-2 text-[var(--color-text-secondary)]">Origem</th>
            <th className="px-3 py-2 text-right text-[var(--color-text-secondary)]">Valor</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-hairline)]">
          {expenses.map((e) => (
            <tr key={e.id}>
              <td className="px-3 py-2 text-[var(--color-text-primary)]">{new Date(e.expense_date).toLocaleDateString("pt-PT")}</td>
              <td className="px-3 py-2 text-[var(--color-text-primary)]">{e.merchant}</td>
              <td className="px-3 py-2 text-[var(--color-text-primary)]">{e.category}</td>
              <td className="px-3 py-2 text-[var(--color-text-tertiary)]">{e.source}</td>
              <td className="px-3 py-2 text-right text-[var(--color-text-primary)]">
                {formatCurrency(e.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
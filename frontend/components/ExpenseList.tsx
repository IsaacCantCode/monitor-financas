import { Expense } from "@/lib/api";

type Props = { expenses: Expense[] };

export default function ExpenseList({ expenses }: Props) {
  if (expenses.length === 0) {
    return <p className="text-sm text-slate-500">Ainda não há despesas registadas.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-white shadow-sm">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-left">
          <tr>
            <th className="px-3 py-2">Data</th>
            <th className="px-3 py-2">Comerciante</th>
            <th className="px-3 py-2">Categoria</th>
            <th className="px-3 py-2">Origem</th>
            <th className="px-3 py-2 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {expenses.map((e) => (
            <tr key={e.id} className="border-t">
              <td className="px-3 py-2">{new Date(e.expense_date).toLocaleDateString("pt-PT")}</td>
              <td className="px-3 py-2">{e.merchant}</td>
              <td className="px-3 py-2">{e.category}</td>
              <td className="px-3 py-2">{e.source}</td>
              <td className="px-3 py-2 text-right">
                {new Intl.NumberFormat("pt-PT", { style: "currency", currency: e.currency }).format(e.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

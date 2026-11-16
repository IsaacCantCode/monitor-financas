"use client";

import { useEffect, useState } from "react";
import ExpenseForm from "@/components/ExpenseForm";
import ExpenseList from "@/components/ExpenseList";
import { Expense, listarDespesas } from "@/lib/api";

export default function HomePage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    listarDespesas()
      .then(setExpenses)
      .catch((err) => setErro(err instanceof Error ? err.message : "Erro ao carregar despesas."));
  }, []);

  return (
    <>
      <ExpenseForm onCreated={(nova) => setExpenses((atual) => [nova, ...atual])} />
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <ExpenseList expenses={expenses} />
    </>
  );
}

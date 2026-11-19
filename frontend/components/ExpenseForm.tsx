"use client";

import { FormEvent, useState, useEffect } from "react";
import { criarDespesaFoto, criarDespesaTexto, Expense, obterContas, Account } from "@/lib/api";
import AccountSelector from "./AccountSelector";

const CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"];

type Props = { onCreated: (expense: Expense) => void };

export default function ExpenseForm({ onCreated }: Props) {
  const [modo, setModo] = useState<"texto" | "foto" | "manual">("texto");
  const [texto, setTexto] = useState("");
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [contas, setContas] = useState<Account[]>([]);
  const [showAccountNotes, setShowAccountNotes] = useState(false);

  // Manual form fields
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [expense_date, setExpenseDate] = useState("");
  const [category, setCategory] = useState("");
  const [account_id, setAccountId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  // Load accounts on mount
  useEffect(() => {
    obterContas().then(setContas).catch(() => {});
  }, []);

  async function submeter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (modo === "foto" && !ficheiro) {
      setErro("Escolhe uma imagem primeiro.");
      return;
    }
    if (modo === "manual" && (!merchant.trim() || !amount || !expense_date || !category)) {
      setErro("Preenche todos os campos obrigatórios.");
      return;
    }

    setCarregando(true);
    try {
      let expense: Expense;
      if (modo === "manual") {
        expense = await criarDespesaTexto(JSON.stringify({
          merchant: merchant.trim(),
          amount: parseFloat(amount),
          expense_date,
          category,
          account_id,
          notes: notes.trim() || undefined,
        }));
      } else {
        expense = modo === "texto"
          ? await criarDespesaTexto(texto)
          : await criarDespesaFoto(ficheiro as File);
      }
      onCreated(expense);
      setTexto("");
      setFicheiro(null);
      setMerchant("");
      setAmount("");
      setExpenseDate("");
      setCategory("");
      setAccountId(null);
      setNotes("");
      (event.target as HTMLFormElement).reset();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro desconhecido.");
    } finally {
      setCarregando(false);
    }
  }

  const botaoBase = "rounded-md px-3 py-1.5 text-sm font-medium";

  return (
    <form onSubmit={submeter} className="space-y-4 rounded-lg border bg-white p-4 shadow-sm">
      <div className="flex gap-2">
        <button type="button" onClick={() => setModo("texto")}
          className={`${botaoBase} ${modo === "texto" ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
          Texto (IA)
        </button>
        <button type="button" onClick={() => setModo("foto")}
          className={`${botaoBase} ${modo === "foto" ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
          Foto de talão
        </button>
        <button type="button" onClick={() => setModo("manual")}
          className={`${botaoBase} ${modo === "manual" ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
          Manual
        </button>
      </div>

      {modo === "texto" && (
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={300}
          required
          placeholder='Ex.: "Almoço 12.50€"'
          className="w-full rounded-md border px-3 py-2"
        />
      )}

      {modo === "foto" && (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)}
          className="w-full text-sm"
        />
      )}

      {modo === "manual" && (
        <div className="space-y-3">
          <div>
            <label htmlFor="merchant" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Merchant *
            </label>
            <input
              id="merchant"
              type="text"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              maxLength={200}
              required
              placeholder="Ex: Starbucks"
              className="w-full rounded-md border px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="amount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Valor (€) *
              </label>
              <input
                id="amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                placeholder="12.50"
                className="w-full rounded-md border px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="expense_date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Data *
              </label>
              <input
                id="expense_date"
                type="date"
                value={expense_date}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
                className="w-full rounded-md border px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Categoria *
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="">Seleciona...</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <AccountSelector
            contas={contas}
            value={account_id}
            onChange={setAccountId}
            label="Conta (opcional)"
          />

          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Notas (opcional)
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Notas adicionais..."
              className="w-full rounded-md border px-3 py-2"
            />
          </div>
        </div>
      )}

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      <button type="submit" disabled={carregando}
        className="rounded-md bg-emerald-600 px-4 py-2 text-white disabled:opacity-50">
        {carregando ? "A processar..." : modo === "manual" ? "Registar despesa" : "Extrair e registar"}
      </button>
    </form>
  );
}

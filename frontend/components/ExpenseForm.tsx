"use client";

import { FormEvent, useState, useEffect } from "react";
import {
  criarDespesaFoto,
  criarDespesaTexto,
  Expense,
  obterContas,
  Account,
  previewDespesaTexto,
  previewDespesaFoto,
  confirmarDespesa,
  ExpensePreview,
  ExpenseConfirmData
} from "@/lib/api";
import AccountSelector from "./AccountSelector";
import ExpensePreviewForm from "./ExpensePreviewForm";
import { toast } from "sonner";

const CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"];

type Props = { onCreated: (expense: Expense) => void };

type Mode = "texto" | "foto" | "manual";
type State = "idle" | "extracting" | "review" | "confirming";

export default function ExpenseForm({ onCreated }: Props) {
  const [modo, setModo] = useState<Mode>("texto");
  const [texto, setTexto] = useState("");
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [state, setState] = useState<State>("idle");
  const [erro, setErro] = useState<string | null>(null);
  const [contas, setContas] = useState<Account[]>([]);
  const [preview, setPreview] = useState<ExpensePreview | null>(null);

  // Manual form fields (for "manual" mode)
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [expense_date, setExpenseDate] = useState("");
  const [category, setCategory] = useState("");

  // Load accounts on mount
  useEffect(() => {
    obterContas().then(setContas).catch(() => {});
  }, []);

  // Reset form to idle state
  function resetToIdle() {
    setPreview(null);
    setState("idle");
    setTexto("");
    setFicheiro(null);
    setMerchant("");
    setAmount("");
    setExpenseDate("");
    setCategory("");
    setErro(null);
  }

  // Handle text input submission -> preview
  async function handleTextoSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!texto.trim()) {
      setErro("Escreve uma descrição da despesa.");
      return;
    }
    setErro(null);
    setState("extracting");
    try {
      const previewData = await previewDespesaTexto(texto.trim());
      setPreview(previewData);
      setState("review");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao analisar texto.");
      setState("idle");
    }
  }

  // Handle photo submission -> preview
  async function handleFotoSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ficheiro) {
      setErro("Escolhe uma imagem primeiro.");
      return;
    }
    setErro(null);
    setState("extracting");
    try {
      const previewData = await previewDespesaFoto(ficheiro);
      setPreview(previewData);
      setState("review");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao analisar imagem.");
      setState("idle");
    }
  }

  // Handle manual form submission -> preview (create preview manually)
  async function handleManualSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!merchant.trim() || !amount || !expense_date || !category) {
      setErro("Preenche todos os campos obrigatórios.");
      return;
    }
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setErro("Valor inválido.");
      return;
    }
    setErro(null);
    setState("extracting");

    // Create a manual preview object
    const manualPreview: ExpensePreview = {
      merchant: merchant.trim(),
      amount: amountNum,
      currency: "EUR",
      expense_date,
      category,
      source: "manual",
      raw_input: null,
      duplicates: [],
      warning: null,
    };
    setPreview(manualPreview);
    setState("review");
  }

  // Handle confirmation from ExpensePreviewForm
  async function handleConfirm(confirmData: ExpenseConfirmData) {
    setState("confirming");
    try {
      const expense = await confirmarDespesa(confirmData);
      onCreated(expense);
      resetToIdle();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao registar despesa.");
      setState("review"); // Go back to review on error
    }
  }

  // Handle cancel from ExpensePreviewForm
  function handleCancel() {
    resetToIdle();
  }

  const botaoBase = "rounded-md px-3 py-1.5 text-sm font-medium";

  // Render different states
  if (state === "extracting") {
    return (
      <div className="space-y-4 rounded-lg border bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3 text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-gray-600 dark:text-gray-400">A analisar com IA...</p>
        </div>
      </div>
    );
  }

  if (state === "review" && preview) {
    return (
      <ExpensePreviewForm
        preview={preview}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
        contas={contas}
      />
    );
  }

  // State === "idle" - show input forms
  return (
    <form onSubmit={state === "idle" ? (modo === "texto" ? handleTextoSubmit : modo === "foto" ? handleFotoSubmit : handleManualSubmit) : () => {}}
      className="space-y-4 rounded-lg border bg-white p-4 shadow-sm"
    >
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
            value={null}
            onChange={() => {}}
            label="Conta (opcional - define na revisão)"
            disabled
          />
        </div>
      )}

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      <button type="submit" disabled={state !== "idle"}
        className="rounded-md bg-emerald-600 px-4 py-2 text-white disabled:opacity-50">
        {modo === "manual" ? "Continuar para revisão" : "Extrair e rever"}
      </button>
    </form>
  );
}
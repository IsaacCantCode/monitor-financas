"use client";

import { FormEvent, useState, useEffect } from "react";
import {
  Expense,
  obterContas,
  Account,
  previewDespesaTexto,
  previewDespesaFoto,
  previewExtratoImagem,
  confirmarDespesa,
  ExpensePreview,
  ExpenseConfirmData
} from "@/lib/api";
import AccountSelector from "./AccountSelector";
import ExpensePreviewForm from "./ExpensePreviewForm";
import { GlassPill, GlassButton } from "@/components/ui";

const CATEGORIES = ["Alimentação", "Transporte", "Saúde", "Lazer", "Casa", "Compras", "Outros"];

type Props = { onCreated: (expense: Expense) => void };

type Mode = "texto" | "foto" | "manual" | "extrato";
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

  // Handle extrato imagem submission -> preview
  async function handleExtratoSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ficheiro) {
      setErro("Escolhe uma imagem do extrato primeiro.");
      return;
    }
    setErro(null);
    setState("extracting");
    try {
      const previewData = await previewExtratoImagem(ficheiro);
      setPreview(previewData);
      setState("review");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao analisar extrato.");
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

  // Render different states
  if (state === "extracting") {
    return (
      <div className="glass-card p-8 text-center">
        <div className="flex items-center gap-3 justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-positive)] mx-auto"></div>
          <p className="text-white/50">A analisar com IA...</p>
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
    <form onSubmit={state === "idle" ? (modo === "texto" ? handleTextoSubmit : modo === "foto" ? handleFotoSubmit : modo === "extrato" ? handleExtratoSubmit : handleManualSubmit) : () => {}}
      className="glass-card glass-neutral p-6 sm:p-8 space-y-4"
    >
      <div className="flex gap-2 flex-wrap">
        <GlassPill active={modo === "texto"} onClick={() => setModo("texto")} className="liquid-pill">
          Texto (IA)
        </GlassPill>
        <GlassPill active={modo === "foto"} onClick={() => setModo("foto")} className="liquid-pill">
          Foto de talão
        </GlassPill>
        <GlassPill active={modo === "extrato"} onClick={() => setModo("extrato")} className="liquid-pill">
          Extrato (Imagem)
        </GlassPill>
        <GlassPill active={modo === "manual"} onClick={() => setModo("manual")} className="liquid-pill">
          Manual
        </GlassPill>
      </div>

      {modo === "texto" && (
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={300}
          required
          placeholder='Ex.: "Almoço 12.50€"'
          className="glass-input w-full px-4 py-3"
        />
      )}

      {modo === "foto" && (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)}
          className="w-full text-sm text-white/50"
        />
      )}

      {modo === "extrato" && (
        <>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)}
            className="w-full text-sm text-white/50"
          />
          <p className="text-xs text-white/40">Carrega uma imagem de extrato bancário. A IA extrairá o maior débito visível.</p>
        </>
      )}

      {modo === "manual" && (
        <div className="space-y-3">
          <div>
            <label htmlFor="merchant" className="block text-sm font-medium text-white/60 mb-1">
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
              className="glass-input w-full px-4 py-3"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="amount" className="block text-sm font-medium text-white/60 mb-1">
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
                className="glass-input w-full px-4 py-3"
              />
            </div>
            <div>
              <label htmlFor="expense_date" className="block text-sm font-medium text-white/60 mb-1">
                Data *
              </label>
              <input
                id="expense_date"
                type="date"
                value={expense_date}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
                className="glass-input w-full px-4 py-3"
              />
            </div>
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-white/60 mb-1">
              Categoria *
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="glass-input w-full px-4 py-3"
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

      {erro && (
        <p className="text-sm text-red-400" role="alert">
          {erro}
        </p>
      )}

      <GlassButton type="submit" disabled={state !== "idle"} className="liquid-control w-full">
        {modo === "manual" ? "Continuar para revisão" : "Extrair e rever"}
      </GlassButton>
    </form>
  );
}
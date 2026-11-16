"use client";

import { FormEvent, useState } from "react";
import { criarDespesaFoto, criarDespesaTexto, Expense } from "@/lib/api";

type Props = { onCreated: (expense: Expense) => void };

export default function ExpenseForm({ onCreated }: Props) {
  const [modo, setModo] = useState<"texto" | "foto">("texto");
  const [texto, setTexto] = useState("");
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function submeter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (modo === "foto" && !ficheiro) {
      setErro("Escolhe uma imagem primeiro.");
      return;
    }

    setCarregando(true);
    try {
      const expense = modo === "texto"
        ? await criarDespesaTexto(texto)
        : await criarDespesaFoto(ficheiro as File);
      onCreated(expense);
      setTexto("");
      setFicheiro(null);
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
          Texto
        </button>
        <button type="button" onClick={() => setModo("foto")}
          className={`${botaoBase} ${modo === "foto" ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
          Foto de talão
        </button>
      </div>

      {modo === "texto" ? (
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={300}
          required
          placeholder='Ex.: "Almoço 12.50€"'
          className="w-full rounded-md border px-3 py-2"
        />
      ) : (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setFicheiro(e.target.files?.[0] ?? null)}
          className="w-full text-sm"
        />
      )}

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      <button type="submit" disabled={carregando}
        className="rounded-md bg-emerald-600 px-4 py-2 text-white disabled:opacity-50">
        {carregando ? "A extrair dados..." : "Registar despesa"}
      </button>
    </form>
  );
}

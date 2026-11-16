// Cliente HTTP centralizado: todas as chamadas à API passam por aqui
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type Expense = {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  expense_date: string;
  category: string;
  source: "foto" | "texto";
  created_at: string;
};

export type Summary = {
  totais_por_categoria: Record<string, number>;
  sugestoes: string[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, init);
  if (!response.ok) {
    // O backend devolve mensagens em português no campo "detail"
    let mensagem = "Ocorreu um erro inesperado. Tenta novamente.";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") mensagem = body.detail;
    } catch {
      // Resposta sem JSON: fica com a mensagem genérica
    }
    throw new Error(mensagem);
  }
  return response.json() as Promise<T>;
}

export function criarDespesaTexto(texto: string): Promise<Expense> {
  return request<Expense>("/expenses/texto", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto }),
  });
}

export function criarDespesaFoto(file: File): Promise<Expense> {
  const form = new FormData();
  form.append("file", file);
  return request<Expense>("/expenses/foto", { method: "POST", body: form });
}

export function listarDespesas(limite = 50): Promise<Expense[]> {
  return request<Expense[]>(`/expenses?limite=${limite}`);
}

export function obterResumo(): Promise<Summary> {
  return request<Summary>("/resumo");
}

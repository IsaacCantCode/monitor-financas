// Cliente HTTP centralizado: todas as chamadas à API passam por aqui
// Em produção, usa proxy via /api/proxy/* para enviar cookie do domínio do frontend
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const USE_PROXY = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_USE_PROXY === "true";

function getApiPath(path: string): string {
  if (USE_PROXY) {
    // Remove /api prefix since proxy already adds it
    const cleanPath = path.startsWith("/api") ? path.slice(4) : path;
    return `/api/proxy${cleanPath}`;
  }
  return `${API_URL}${path}`;
}

export type Expense = {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  expense_date: string;
  category: string;
  source: "foto" | "texto" | "chat" | "extrato";
  raw_input: string | null;
  account_id: string | null;
  notes: string | null;
  created_at: string;
};

export type ExpensePreview = {
  merchant: string;
  amount: number;
  currency: string;
  expense_date: string;
  category: string;
  source: string;
  raw_input: string | null;
  duplicates: Expense[];
  warning: string | null;
};

export type DuplicateCheck = {
  duplicates: Expense[];
  count: number;
};

export type ExpenseConfirmData = {
  merchant: string;
  amount: number;
  currency: string;
  expense_date: string;
  category: string;
  account_id: string | null;
  notes: string | null;
  source: string;
  raw_input: string | null;
};

export type Income = {
  id: string;
  source: string;
  amount: number;
  currency: string;
  frequency: "mensal" | "anual" | "pontual";
  income_date: string;
  category: "Salário" | "Freelance" | "Investimentos" | "Rendas" | "Outros";
  notes: string | null;
  account_id: string | null;
  created_at: string;
};

export type Account = {
  id: string;
  name: string;
  type: "corrente" | "poupanca" | "investimento" | "credito";
  balance_inicial: number;
  saldo_atual: number;
  currency: string;
  is_asset: boolean;
  updated_at: string;
};

export type Summary = {
  totais_por_categoria: Record<string, number>;
  sugestoes: string[];
};

export type ResumoFinanceiro = {
  periodo: string;
  total_rendimento: number;
  total_despesas: number;
  poupanca: number;
  taxa_poupanca: number;
  por_categoria_despesa: Record<string, number>;
  por_fonte_rendimento: Record<string, number>;
  patrimonio_liquido: number;
  total_ativos: number;
  total_passivos: number;
  encargos_fixos_mensal: number;
  encargos_fixos_anual: number;
  ratio_fixos_rendimento: number;
  despesas_variaveis: number;
  sugestoes?: string[];
};

export type RecurringExpense = {
  id: string;
  merchant: string;
  amount: number;
  currency: string;
  category: string;
  frequency: "mensal" | "trimestral" | "semestral" | "anual";
  start_date: string;
  end_date: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type RecurringExpenseCreate = Omit<RecurringExpense, "id" | "created_at" | "updated_at">;
export type RecurringExpenseUpdate = Partial<RecurringExpenseCreate>;

export type RecurringExpenseSummary = {
  total_mensal: number;
  total_anual: number;
  por_frequencia: Record<string, number>;
  por_categoria: Record<string, number>;
  count_ativas: number;
};

export type HistoricalMonth = {
  mes: string; // Format: "YYYY-MM"
  rendimento: number;
  despesas: number;
  poupanca: number;
};

export type ResumoHistorico = {
  meses: HistoricalMonth[];
};

export type AccountSummaryItem = {
  id: string;
  name: string;
  type: string;
  balance_inicial: number;
  total_rendimentos: number;
  total_despesas: number;
  saldo_atual: number;
  is_asset: boolean;
};

export type AccountSummary = {
  contas: AccountSummaryItem[];
  total_ativos: number;
  total_passivos: number;
  patrimonio_liquido: number;
};

export type AccountsSummary = {
  total_ativos: number;
  total_passivos: number;
  patrimonio_liquido: number;
};

export type Periodo = "semanal" | "mensal" | "bimestral" | "trimestral" | "semestral" | "anual" | "todo";

// Auth types
export type User = {
  id: string;
  email: string;
  created_at: string;
};

export type TokenWithUser = {
  access_token: string;
  token_type: string;
  user: User;
};

export type PasswordUpdateData = {
  old_password: string;
  new_password: string;
};

export async function updatePassword(data: PasswordUpdateData): Promise<void> {
  return request<void>("/auth/password", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

// Wrapper com credentials: 'include' para enviar/receber cookie httpOnly
async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(getApiPath(path), {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (response.status === 401) {
    // Se não estiver autenticado, redirecionar para login
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
    throw new Error("Não autenticado");
  }

  return response;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(`/api${path}`, init);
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
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

// --- Auth ---
export async function register(email: string, password: string): Promise<User> {
  const res = await apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error((await res.json()).detail);
  return res.json();
}

export async function login(email: string, password: string): Promise<TokenWithUser> {
  const form = new URLSearchParams({ username: email, password });
  const res = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  if (!res.ok) throw new Error("Credenciais inválidas");
  return res.json();
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
}

export async function me(): Promise<User | null> {
  try {
    const res = await apiFetch("/api/auth/me");
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

// --- Despesas ---
export interface CriarDespesaTextoData {
  texto: string;
  account_id?: string | null;
  notes?: string | null;
}

export function criarDespesaTexto(data: CriarDespesaTextoData | string): Promise<Expense> {
  const payload = typeof data === "string" ? { texto: data } : data;
  return request<Expense>("/expenses/texto", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function criarDespesaFoto(file: File): Promise<Expense> {
  const form = new FormData();
  form.append("file", file);
  return request<Expense>("/expenses/foto", { method: "POST", body: form });
}

export function uploadExtrato(file: File): Promise<{ created: number; expenses: Expense[]; errors: string[] }> {
  const form = new FormData();
  form.append("file", file);
  return request("/expenses/extrato", { method: "POST", body: form });
}

export interface ExpenseFilters {
  limite?: number;
  offset?: number;
  categoria?: string;
  periodo?: Periodo;
  search?: string;
  source?: string;
  account_id?: string;
}

// --- FASE 9: Export CSV & Extrato Imagem ---
export function exportarDespesasCSV(filtros: ExpenseFilters = {}): Promise<Blob> {
  const params = new URLSearchParams();
  if (filtros.categoria) params.set("categoria", filtros.categoria);
  if (filtros.periodo) params.set("periodo", filtros.periodo);
  if (filtros.search) params.set("search", filtros.search);
  if (filtros.source) params.set("source", filtros.source);
  if (filtros.account_id) params.set("account_id", filtros.account_id);

  return fetch(getApiPath(`/expenses/export?${params.toString()}`), {
    credentials: "include",
  }).then(async (res) => {
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || "Erro ao exportar CSV");
    }
    return res.blob();
  });
}

export function previewExtratoImagem(file: File): Promise<ExpensePreview> {
  const form = new FormData();
  form.append("file", file);
  return request<ExpensePreview>("/expenses/extrato-imagem", { method: "POST", body: form });
}

export function listarDespesas(filtros: ExpenseFilters = {}): Promise<Expense[]> {
  const params = new URLSearchParams();
  if (filtros.limite) params.set("limite", String(filtros.limite));
  if (filtros.offset) params.set("offset", String(filtros.offset));
  if (filtros.categoria) params.set("categoria", filtros.categoria);
  if (filtros.periodo) params.set("periodo", filtros.periodo);
  if (filtros.search) params.set("search", filtros.search);
  if (filtros.source) params.set("source", filtros.source);

  return request<Expense[]>(`/expenses?${params.toString()}`);
}

export interface ExpenseUpdateData {
  merchant?: string;
  amount?: number;
  expense_date?: string;
  category?: string;
  account_id?: string | null;
  notes?: string | null;
}

export function editarDespesa(id: string, dados: ExpenseUpdateData): Promise<Expense> {
  return request<Expense>(`/expenses/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });
}

export function apagarDespesa(id: string): Promise<void> {
  return request<void>(`/expenses/${id}`, { method: "DELETE" });
}

// --- FASE 4: Preview / Confirm / Duplicados ---
export function previewDespesaTexto(texto: string): Promise<ExpensePreview> {
  return request<ExpensePreview>("/expenses/preview/texto", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto }),
  });
}

export function previewDespesaFoto(file: File): Promise<ExpensePreview> {
  const form = new FormData();
  form.append("file", file);
  return request<ExpensePreview>("/expenses/preview/foto", { method: "POST", body: form });
}

export function verificarDuplicado(merchant: string, amount: number, expense_date: string): Promise<DuplicateCheck> {
  const params = new URLSearchParams({ merchant, amount: String(amount), expense_date });
  return request<DuplicateCheck>(`/expenses/check-duplicate?${params.toString()}`);
}

export function confirmarDespesa(data: ExpenseConfirmData): Promise<Expense> {
  return request<Expense>("/expenses/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

// --- Rendimentos ---
export function criarRendimento(data: Omit<Income, "id" | "created_at">): Promise<Income> {
  return request<Income>("/incomes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function obterRendimentos(periodo: Periodo = "mensal", limite = 100): Promise<Income[]> {
  return request<Income[]>(`/incomes?periodo=${periodo}&limite=${limite}`);
}

export function atualizarRendimento(id: string, data: Partial<Income>): Promise<Income> {
  return request<Income>(`/incomes/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function apagarRendimento(id: string): Promise<void> {
  return request<void>(`/incomes/${id}`, { method: "DELETE" });
}

// --- Contas ---
export function criarConta(data: Omit<Account, "id" | "updated_at" | "saldo_atual">): Promise<Account> {
  return request<Account>("/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function obterContas(): Promise<Account[]> {
  return request<Account[]>("/accounts");
}

export function atualizarConta(id: string, data: Partial<Omit<Account, "id" | "updated_at" | "saldo_atual">>): Promise<Account> {
  return request<Account>(`/accounts/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function apagarConta(id: string): Promise<void> {
  return request<void>(`/accounts/${id}`, { method: "DELETE" });
}

export function obterResumoContas(): Promise<AccountSummary> {
  return request<AccountSummary>("/accounts/summary");
}

export function obterResumoContasSimples(): Promise<AccountsSummary> {
  return request<AccountsSummary>("/accounts/summary");
}

// --- Resumos ---
export function obterResumo(periodo: Periodo = "mensal"): Promise<Summary> {
  return request<Summary>(`/resumo?periodo=${periodo}`);
}

export function obterResumoFinanceiro(periodo: Periodo = "mensal"): Promise<ResumoFinanceiro> {
  return request<ResumoFinanceiro>(`/resumo-financeiro?periodo=${periodo}`);
}

export function obterResumoHistorico(meses: number = 6): Promise<ResumoHistorico> {
  return request<ResumoHistorico>(`/resumo-historico?meses=${meses}`);
}

// --- Despesas Fixas / Recorrentes ---
export function obterDespesasFixas(active: boolean | null = null): Promise<RecurringExpense[]> {
  const params = active !== null ? `?active=${active}` : "";
  return request<RecurringExpense[]>(`/recurring${params}`);
}

export function criarDespesaFixa(data: RecurringExpenseCreate): Promise<RecurringExpense> {
  return request<RecurringExpense>("/recurring", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function atualizarDespesaFixa(id: string, data: RecurringExpenseUpdate): Promise<RecurringExpense> {
  return request<RecurringExpense>(`/recurring/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function apagarDespesaFixa(id: string): Promise<void> {
  return request<void>(`/recurring/${id}`, { method: "DELETE" });
}

export function obterResumoDespesasFixas(): Promise<RecurringExpenseSummary> {
  return request<RecurringExpenseSummary>("/recurring/summary");
}

// --- FASE 10: Insights Dinâmicos ---
export interface InsightsResponse {
  periodo: string;
  insights: string[];
}

export async function obterInsights(periodo: string): Promise<InsightsResponse> {
  return request<InsightsResponse>(`/insights?periodo=${periodo}`);
}

// --- FASE 11: Comparação de Períodos ---
export type PeriodoComparacao = {
  inicio: string;
  fim: string;
  total: number;
};

export type VariacaoCategoria = {
  atual: number;
  anterior: number;
  delta_abs: number;
  delta_pct: number;
};

export type Comparacao = {
  periodo: string;
  periodo_atual: PeriodoComparacao;
  periodo_anterior: PeriodoComparacao;
  delta_total: number;
  delta_total_pct: number;
  por_categoria: Record<string, VariacaoCategoria>;
};

export async function obterComparacao(periodo: string): Promise<Comparacao> {
  const res = await apiFetch(`/api/comparacao?periodo=${periodo}`);
  if (!res.ok) throw new Error("Falha ao obter comparação");
  return res.json();
}

// --- FASE 12 — ORÇAMENTOS (US-19) ---
export type Budget = {
  id: string;
  category: string;
  amount: number;
  period: "mensal" | "trimestral" | "anual";
  created_at: string;
  updated_at: string;
};

export type BudgetStatus = {
  budget_id: string;
  category: string;
  limit: number;
  spent: number;
  remaining: number;
  pct_used: number;
  status: "ok" | "warning" | "exceeded";
};

export type BudgetStatusList = {
  budgets: BudgetStatus[];
  total_limit: number;
  total_spent: number;
};

export async function obterOrcamentos(): Promise<Budget[]> {
  return request<Budget[]>("/budgets");
}

export async function criarOrcamento(data: { category: string; amount: number; period: "mensal" | "trimestral" | "anual" }): Promise<Budget> {
  return request<Budget>("/budgets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function atualizarOrcamento(id: string, data: { category: string; amount: number; period: "mensal" | "trimestral" | "anual" }): Promise<Budget> {
  return request<Budget>(`/budgets/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function apagarOrcamento(id: string): Promise<void> {
  return request<void>(`/budgets/${id}`, { method: "DELETE" });
}

export async function obterStatusOrcamentos(periodo: "mensal" | "trimestral" | "anual" = "mensal"): Promise<BudgetStatusList> {
  return request<BudgetStatusList>(`/budgets/status?periodo=${periodo}`);
}

// --- FASE 12 — ALERTAS (US-18) ---
export type SpendingAlert = {
  id: string;
  budget_id: string;
  threshold_pct: 80 | 100;
  is_active: boolean;
  last_triggered_at: string | null;
  created_at: string;
};

export type ActiveAlert = {
  budget_id: string;
  category: string;
  limit: number;
  spent: number;
  pct_used: number;
  threshold_pct: number;
  message: string;
};

export async function obterAlertas(): Promise<SpendingAlert[]> {
  return request<SpendingAlert[]>("/alerts");
}

export async function criarAlerta(data: { budget_id: string; threshold_pct: 80 | 100 }): Promise<SpendingAlert> {
  return request<SpendingAlert>("/alerts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function apagarAlerta(id: string): Promise<void> {
  return request<void>(`/alerts/${id}`, { method: "DELETE" });
}

export async function obterAlertasAtivos(): Promise<ActiveAlert[]> {
  return request<ActiveAlert[]>("/alerts/active");
}

// --- FASE 12 — PREVISÕES (US-20) ---
export type ForecastMonth = {
  mes: string;
  previsto: number;
  real: number | null;
};

export type PrevisaoResponse = {
  categoria: string;
  media_movel_3m: number;
  previsao_proximo_mes: number;
  historico: ForecastMonth[];
  total_previsao: number;
};

export async function obterPrevisao(): Promise<PrevisaoResponse[]> {
  return request<PrevisaoResponse[]>("/previsao");
}
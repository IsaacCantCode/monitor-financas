# Monitor de Finanças — Estado do Projeto (FASE 6.6 Concluída + Mobile Polish)

**Última atualização**: 2026-11-21  
**Branch**: main  
**Build status**: ✅ Passing (Turbopack, 547ms)

---

## 1. Stack e Versões

### Frontend (`frontend/package.json`)
| Dependência | Versão | Notas |
|-------------|--------|-------|
| Next.js | 16.4.6 | App Router, Turbopack, React 19 |
| React | 19.3.0 | |
| React DOM | 19.3.0 | |
| Tailwind CSS | 4.3.3 | `@utility` syntax, CSS custom properties |
| @tailwindcss/turbopack | 4.3.3 | |
| Recharts | 3.10.1 | Gráficos (lazy-loaded via `dynamic`) |
| Sonner | 2.0.8 | Toasts |
| date-fns | 4.4.0 | Formatação de datas |
| TypeScript | 5.x | Strict mode |

### Backend (`backend/requirements.txt`)
| Dependência | Versão | Notas |
|-------------|--------|-------|
| FastAPI | 0.115.6 | |
| Uvicorn | 0.32.1 | |
| SQLAlchemy | 2.0.36 | Async não usado (sync Session) |
| psycopg2-binary | 2.9.10 | PostgreSQL driver |
| Pydantic | 2.10.3 | Validação |
| Pydantic Settings | 2.6.1 | Config via `.env` |
| python-multipart | 0.0.12 | Form data upload |
| OpenAI | 1.57.0 | Cliente Groq-compatível |
| python-jose[cryptography] | 3.3.0 | JWT |
| Passlib[bcrypt] | 1.7.4 | Hash passwords |
| email-validator | 2.1.0 | |

---

## 2. Estrutura de Diretórios

### Frontend (`frontend/`)
```
frontend/
├── app/
│   ├── layout.tsx                 # Root layout, Providers, AmbientFoggyLight
│   ├── page.tsx                   # Home: ExpenseForm + ExpenseList
│   ├── globals.css                # Design tokens + @utility glass-* classes
│   ├── Providers.tsx              # Sonner Toaster + Header (no Sidebar)
│   ├── middleware.ts              # Auth guard (cookie-based)
│   ├── login/page.tsx             # Login page
│   ├── register/page.tsx          # Register page
│   ├── dashboard/page.tsx         # Dashboard completo (KPIs, gráficos, tabela)
│   ├── rendimentos/page.tsx       # CRUD Rendimentos
│   ├── contas/page.tsx            # CRUD Contas + NetWorthCard
│   ├── despesas-fixas/page.tsx    # CRUD Despesas Fixas/Recorrentes
│   └── _not-found.tsx             # 404 page
├── components/
│   ├── ui/
│   │   ├── index.ts               # Barrel export
│   │   ├── GlassPill.tsx          # Navigation/action pills (data-active attribute)
│   │   └── GlassButton.tsx        # Primary CTAs (gradient, scale hover)
│   ├── Header.tsx                 # Sticky header, flex flex-wrap, mobile accordion
│   ├── ExpenseForm.tsx            # Registo: Texto/Foto/Manual → Preview → Confirm
│   ├── ExpensePreviewForm.tsx     # Revisão + deduplicação + confirmação
│   ├── ExpenseList.tsx            # Lista simples (home page)
│   ├── ExpenseTable.tsx           # Tabela com ações (dashboard)
│   ├── ExpenseFilters.tsx         # Filtros categoria/período/search
│   ├── EditExpenseModal.tsx       # Modal edição despesa
│   ├── DeleteExpenseDialog.tsx    # Confirmação apagar
│   ├── AccountSelector.tsx        # Select contas (com saldo)
│   ├── KpiCards.tsx               # 4 cards: Rendimento, Despesas, Poupança, Taxa
│   ├── CategoryChart.tsx          # Recharts pie chart
│   ├── IncomeExpenseChart.tsx     # Recharts area chart (stacked opcional)
│   ├── NetWorthCard.tsx           # Património líquido
│   ├── FixedExpensesCard.tsx      # Resumo encargos fixos
│   ├── Suggestions.tsx            # Dicas baseadas em resumo
│   ├── ChatAssistant.tsx          # Chat IA (mobile dense glass blur, z-index fix)
│   └── AmbientFoggyLight.tsx      # Mouse-following volumetric foggy light
├── lib/
│   ├── api.ts                     # apiFetch, types, all API functions
│   ├── auth.ts                    # localStorage user session
│   └── format.ts                  # formatCurrency, formatCurrencyCompact, formatPercent
└── components/ui/index.ts         # export { GlassPill, GlassButton }
```

### Backend (`backend/app/`)
```
backend/app/
├── main.py                        # FastAPI app, CORS, router includes
├── config.py                      # Settings (Pydantic Settings, .env)
├── db.py                          # SQLAlchemy engine, get_db
├── auth.py                        # hash_password, verify_password, create_access_token
├── deps.py                        # get_current_user (JWT from cookie)
├── schemas.py                     # Pydantic models (request/response)
├── ai.py                          # extract_from_text, extract_from_image (Groq)
└── routers/
    ├── auth.py                    # /register, /login, /logout, /me
    ├── expenses.py                # /expenses/* (CRUD, preview, confirm, extrato)
    ├── incomes.py                 # /incomes (CRUD)
    ├── accounts.py                # /accounts (CRUD, summary, snapshot)
    ├── recurring.py               # /recurring (CRUD, summary)
    ├── summary.py                 # /resumo, /resumo-financeiro, /resumo-historico
    └── chat.py                    # /chat (placeholder)
```

---

## 3. Componentes UI Existentes

### `components/ui/` — Primitivas Reutilizáveis

#### `GlassPill.tsx`
```tsx
type Props = {
  children: ReactNode;
  active?: boolean;           // default: false
  onClick?: () => void;       // button mode
  className?: string;
  href?: string;              // Link mode (next/link)
};
```
**Estados visuais** (via `@utility glass-pill` com `&:hover`, `&[data-active="true"]`):
- **Inactive**: `glass-pill` (bg-white/8→white/2, blur(12px), border-white/10, **whitespace-nowrap**)
- **Active/Hover**: Magnifier bubble (scale(1.08), bg-white/22→white/4→white/14, blur(20px), brightness(1.18), border-white/35, shadow inset+ambient)

**Usado em**: Header (nav links, logout), ExpenseForm (mode selector), rendimentos/contas/despesas-fixas pages (+Novo buttons via liquid-control), ExpensePreviewForm (cancel/confirm).

#### `GlassButton.tsx`
```tsx
type Props = {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
};
```
**Estilo**: `bg-gradient-to-b from-white/15 to-white/5 backdrop-blur-md border border-white/20 border-t-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_10px_20px_-10px_rgba(0,0,0,0.5)] hover:scale-[1.02] hover:from-white/20 hover:to-white/10 disabled:opacity-50`

**Usado em**: ExpenseForm (submit principal — **agora com `liquid-control` class** para consistência visual).

#### `liquid-control` (FASE 6.6 — Primary CTA)
```tsx
// Applied via className="liquid-control" on GlassButton or GlassPill
```
**Estilo**: `bg-gradient-to-b from-white/15 to-white/5 backdrop-blur-md border border-white/20 border-t-white/30 rounded-full font-semibold shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_4px_12px_rgba(0,0,0,0.3)] hover:scale-[1.02] hover:from-white/20 hover:to-white/8 disabled:opacity-50`

**Usado em**: ExpenseForm (submit), rendimentos/contas/despesas-fixas pages (+Novo, Adicionar, Criar/Atualizar), ChatAssistant (floating button).

### `components/` — Componentes de Domínio

| Componente | Props Principais | Onde Usado |
|------------|------------------|------------|
| `Header` | — (self-contained mobile state) | `app/Providers.tsx` | **Mobile Polish**: flex flex-wrap, grid accordion collapse, progressive scroll blur, translucent vignette |
| `ExpenseForm` | `onCreated: (expense: Expense) => void` | `app/page.tsx` (home) | **FASE 6.6**: `glass-card glass-neutral p-6 sm:p-8`, `liquid-pill` modes, `liquid-control` submit |
| `ExpensePreviewForm` | `preview: ExpensePreview`, `onConfirm`, `onCancel`, `contas: Account[]` | `ExpenseForm` (state=review) |
| `ExpenseList` | `expenses: Expense[]` | `app/page.tsx` |
| `ExpenseTable` | `expenses`, `loading`, `onEdit`, `onDelete`, `contas` | `app/dashboard/page.tsx` |
| `ExpenseFilters` | `filtros`, `onChange` | `app/dashboard/page.tsx` |
| `EditExpenseModal` | `expense`, `onClose`, `onSave` | `app/dashboard/page.tsx` |
| `DeleteExpenseDialog` | `expense`, `onClose`, `onConfirm` | `app/dashboard/page.tsx` |
| `AccountSelector` | `value`, `onChange`, `contas`, `label?`, `disabled?` | `ExpenseForm`, `ExpensePreviewForm`, rendimentos/contas pages |
| `KpiCards` | `data: ResumoFinanceiro` | `app/dashboard/page.tsx` | **FASE 6.6**: `glass-emerald/crimson/neutral` + `glass-glare` divs |
| `CategoryChart` | `totais: Record<string, number>` | `app/dashboard/page.tsx` | **FASE 6.6**: `glass-neutral`, `bar-emerald`, category `badge-*` classes |
| `IncomeExpenseChart` | `data`, `stacked?` | `app/dashboard/page.tsx` | **FASE 6.6**: `bar-coral/silver/emerald` bar classes |
| `NetWorthCard` | `data: AccountSummary` | `app/dashboard/page.tsx`, `app/contas/page.tsx` |
| `FixedExpensesCard` | `summary: RecurringExpenseSummary` | `app/dashboard/page.tsx` |
| `Suggestions` | `sugestoes: string[]` | `app/dashboard/page.tsx` |
| `ChatAssistant` | — | `app/Providers.tsx` | **FASE 6.6 + Mobile Polish**: Floating `fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full liquid-control`; mobile dense glass `max-md:bg-[#080b10]/82 max-md:backdrop-blur-2xl max-md:bottom-24` |
| `AmbientFoggyLight` | — | `app/layout.tsx` | **Interactive Liquid Glass**: Mouse-following volumetric fog (650px, blur 120px), updates `--mouse-x/--mouse-y` on `.glass-card` hover for radial highlight |
| `BudgetCard` | `budget: BudgetCardData`, `onEdit`, `onDelete` | `app/orcamentos/page.tsx`, `app/dashboard/page.tsx` (via BudgetSummaryCard) | **FASE 12**: glass-card, progress bar (green/yellow/red), status badge |
| `BudgetSummaryCard` | `budgets: BudgetStatus[]` | `app/dashboard/page.tsx` (sidebar) | **FASE 12**: Top 3 budgets by % used, mini progress bars, "Ver todos" link |
| `AlertBanner` | `alerts?: ActiveAlert[]` | `app/dashboard/page.tsx` | **FASE 12 (US-18)**: Fixed top banner, exceeded (red) + warning (yellow), session dismiss |
| `ForecastCard` | `className?` | `app/dashboard/page.tsx` (sidebar) | **FASE 12 (US-20)**: 3M moving average forecast, top 5 categories, total predicted |

---

## 4. globals.css — Design Tokens + Utilitários Glass

### CSS Custom Properties (`:root`)
```css
/* Color Scheme */
--color-base: #0A0A0F;
--color-surface: #12161F;
--color-elevated: #1A1F2E;

--color-text-primary: #E8E8ED;
--color-text-secondary: #A1A1A6;
--color-text-tertiary: #6E6E73;

--color-accent: #C0C0C8;        /* Metallic silver */
--color-positive: #30D158;      /* Green - income */
--color-negative: #FF453A;      /* Red - expenses */
--color-warning: #FF9F0A;       /* Amber - warnings */

/* Borders */
--border-hairline: rgba(255,255,255,0.08);
--border-hover: rgba(255,255,255,0.16);
--border-focus: var(--color-accent);
--border-input: rgba(255,255,255,0.12);

/* Spacing (4pt base) */
--space-1: 4px;  --space-2: 8px;  --space-3: 12px;
--space-4: 16px; --space-5: 24px; --space-6: 32px;

/* Radius */
--radius-sm: 6px; --radius-md: 8px; --radius-lg: 12px;
--radius-xl: 26px; --radius-full: 9999px;

/* Shadows */
--shadow-xs: inset 0 1px 0 rgba(255,255,255,0.04);
--shadow-sm: inset 0 1px 0 rgba(255,255,255,0.06), 0 1px 2px rgba(0,0,0,0.3);
--shadow-md: inset 0 1px 0 rgba(255,255,255,0.08), 0 4px 12px rgba(0,0,0,0.35);
--shadow-lg: inset 0 1px 0 rgba(255,255,255,0.1), 0 8px 24px rgba(0,0,0,0.4);
--shadow-xl: inset 0 1px 0 rgba(255,255,255,0.12), 0 16px 48px rgba(0,0,0,0.45);
--shadow-glass: inset 0 1px 0 rgba(255,255,255,0.15), 0 4px 20px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.05);

/* Transitions */
--duration-fast: 120ms; --duration-normal: 200ms; --duration-slow: 300ms;
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);
--ease-out-quint: cubic-bezier(0.23, 1, 0.32, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);

/* Z-Index */
--z-base: 1; --z-dropdown: 100; --z-sticky: 200;
--z-overlay: 300; --z-drawer: 400; --z-header: 500;
--z-modal: 600; --z-toast: 700; --z-tooltip: 800;
```

### `@utility` Classes (Tailwind CSS 4)

| Utility | Descrição |
|---------|-----------|
| `glass-card` | Surface principal: blur(28px), gradient bg, border-white/14, shadow, `&::before` radial highlight (420px, `--mouse-x/--mouse-y`), hover border-white/26 + highlight opacity |
| `glass-pill` | Pills navegação/ação: blur(12px), rounded-full, subtle border, `&:hover`, `&[data-active="true"]` → magnifier bubble (scale 1.08, blur 20px, brightness 1.18) |
| `glass-input` | Inputs: bg-black/20, border-white/10, rounded-12px |
| `glass-input-focus` | Focus: border-white/30, bg-black/30 |
| `glass-sphere` | Botões circulares: blur(12px), shadow |
| `glass-sphere-hover` | Hover: scale(1.05) |

**FASE 6.6 — Color Tint Variants:**
| Utility | Descrição |
|---------|-----------|
| `glass-emerald` | Card tint verde (rendimento/poupança positiva) |
| `glass-crimson` | Card tint vermelho (despesas/poupança negativa) |
| `glass-neutral` | Card tint neutro (taxa poupança, contas, charts) |
| `glass-glare` | Highlight overlay absoluto inset (pointer-events: none) |

**FASE 6.6 — Chart & Badge Colors:**
| Utility | Descrição |
|---------|-----------|
| `bar-coral` | Barras rendimento (#FF6B4A) |
| `bar-silver` | Barras despesas fixas (#C0C0C8) |
| `bar-emerald` | Barras poupança/despesas variáveis (#10B981) |
| `badge-emerald` | Badge categoria Alimentação/Outros |
| `badge-coral` | Badge categoria Transporte |
| `badge-amber` | Badge categoria Saúde |
| `badge-indigo` | Badge categoria Lazer |
| `badge-violet` | Badge categoria Casa |
| `badge-rose` | Badge categoria Compras |

**FASE 6.6 — Primary CTA:**
| Utility | Descrição |
|---------|-----------|
| `liquid-control` | Botão primário: bg gradient white/15→white/5, blur(12px), border-white/20, shadow inset+ambient, font-weight:600, hover:scale(1.02) |
| `liquid-control-hover` | Hover state do liquid-control |

### Legacy Aliases (via `@apply`)
```css
.liquid-pill { @apply glass-pill; }
.liquid-card { @apply glass-card; }
.liquid-sphere { @apply glass-sphere; }
.liquid-input { @apply glass-input rounded-full; }
```

### Ambient Background (`body`)
```css
background-color: #06080a;
background-image:
  radial-gradient(ellipse at 10% 20%, rgba(16,185,129,0.18) 0%, rgba(16,185,129,0.08) 30%, transparent 60%),
  radial-gradient(ellipse at 90% 80%, rgba(99,102,241,0.16) 0%, rgba(99,102,241,0.06) 30%, transparent 60%),
  radial-gradient(ellipse at 40% 60%, rgba(255,107,74,0.12) 0%, rgba(255,159,10,0.08) 25%, transparent 55%),
  radial-gradient(ellipse at 50% 50%, rgba(255,255,255,0.03) 0%, transparent 70%);
background-attachment: fixed;
```

---

## 5. apiFetch — Autenticação e Cookies

### Cliente (`frontend/lib/api.ts`)
```typescript
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",           // Envia/recebe cookie httpOnly
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (response.status === 401) {
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new Error("Não autenticado");
  }
  return response;
}
```

### Fluxo de Autenticação

1. **Login** (`POST /api/auth/login`):
   - Backend valida credenciais
   - Cria JWT (`create_access_token`)
   - `response.set_cookie(key="token", httponly=True, samesite="lax", secure=False, path="/")`
   - Retorna `{ access_token, token_type, user }`

2. **Requisições autenticadas**:
   - `apiFetch` usa `credentials: "include"` → cookie `token` enviado automaticamente
   - Backend `get_current_user` (em `deps.py`) lê cookie, valida JWT, retorna `user_id`

3. **Logout** (`POST /api/auth/logout`):
   - `response.delete_cookie(key="token", path="/", httponly=True, samesite="lax")`
   - Frontend `clearUser()` remove `localStorage` + `window.location.href = "/login"`

4. **Middleware Next.js** (`middleware.ts`):
   - Verifica `request.cookies.get("token")`
   - Rotas públicas: `/login`, `/register`
   - Redireciona se sem token em rota protegida, ou com token em rota pública

### localStorage (Frontend-only)
- `auth.ts` salva `{ id, email, created_at }` em `localStorage["monitor_user"]`
- Usado para mostrar email no Header/Sidebar sem round-trip ao backend
- **Não substitui** o cookie httpOnly — é apenas cache de UI

---

## 6. Features Implementadas

### Endpoints Backend (FastAPI)

#### Auth (`/api/auth`)
| Método | Path | Descrição |
|--------|------|-----------|
| POST | `/register` | Registo utilizador |
| POST | `/login` | Login → cookie httpOnly + JWT |
| POST | `/logout` | Apaga cookie |
| GET | `/me` | User atual (valida JWT do cookie) |

#### Despesas (`/api/expenses`)
| Método | Path | Descrição |
|--------|------|-----------|
| POST | `/texto` | **Deprecated** - criar direto |
| POST | `/foto` | **Deprecated** - criar direto |
| POST | `/preview/texto` | Preview IA (não grava) |
| POST | `/preview/foto` | Preview IA (não grava) |
| GET | `/check-duplicate` | Verifica duplicados |
| POST | `/confirm` | Confirma e grava despesa |
| GET | `/` | Lista com filtros (periodo, categoria, search, source, account_id) |
| PUT | `/{id}` | Atualiza despesa |
| DELETE | `/{id}` | Apaga despesa |
| POST | `/extrato` | Upload CSV/OFX → parsing automático |

#### Rendimentos (`/api/incomes`)
| Método | Path | Descrição |
|--------|------|-----------|
| POST | `/` | Criar |
| GET | `/` | Lista (periodo, limite) |
| PUT | `/{id}` | Atualizar |
| DELETE | `/{id}` | Apagar |

#### Contas (`/api/accounts`)
| Método | Path | Descrição |
|--------|------|-----------|
| POST | `/` | Criar |
| GET | `/` | Lista com `saldo_atual` calculado (inicial + rendimentos - despesas) |
| PUT | `/{id}` | Atualizar (inclui `balance_inicial`) |
| DELETE | `/{id}` | Apagar |
| GET | `/summary` | Totais: ativos, passivos, património líquido |
| POST | `/snapshot` | Cria snapshot património (tabela `net_worth_snapshots`) |

#### Despesas Fixas (`/api/recurring`)
| Método | Path | Descrição |
|--------|------|-----------|
| GET | `/` | Lista (active filter) |
| POST | `/` | Criar |
| PUT | `/{id}` | Atualizar |
| DELETE | `/{id}` | Apagar |
| GET | `/summary` | Totais normalizados mensal/anual, por frequência/categoria |

#### Resumos (`/api`)
| Método | Path | Descrição |
|--------|------|-----------|
| GET | `/resumo` | Totais por categoria + sugestões |
| GET | `/resumo-financeiro` | Resumo completo (KPIs dashboard) |
| GET | `/resumo-historico` | Últimos N meses (gráficos evolução) |
| GET | `/insights` | Insights dinâmicos por período (FASE 10) |
| GET | `/comparacao` | Comparação período atual vs anterior (FASE 11) |
| GET | `/previsao` | Previsão próximo mês (média móvel 3M, US-20) |

#### Orçamentos (`/api/budgets`) — FASE 12 (US-19)
| Método | Path | Descrição |
|--------|------|-----------|
| POST | `/` | Criar orçamento |
| GET | `/` | Listar orçamentos |
| PUT | `/{id}` | Atualizar orçamento |
| DELETE | `/{id}` | Apagar orçamento |
| GET | `/status?periodo=` | Status gastos vs limite (ok/warning/exceeded) |

#### Alertas (`/api/alerts`) — FASE 12 (US-18)
| Método | Path | Descrição |
|--------|------|-----------|
| POST | `/` | Criar alerta (threshold 80% ou 100%) |
| GET | `/` | Listar alertas |
| DELETE | `/{id}` | Apagar alerta |
| GET | `/active` | Alertas ativos (gasto >= threshold) |

### Páginas Frontend

| Rota | Descrição | Componentes Principais |
|------|-----------|------------------------|
| `/` | Home - Registo rápido despesas | `ExpenseForm`, `ExpenseList` |
| `/dashboard` | Dashboard completo | `KpiCards`, `IncomeExpenseChart`, `CategoryChart`, `ExpenseTable`, `NetWorthCard`, `FixedExpensesCard`, `Suggestions`, `BudgetSummaryCard`, `ComparisonCard`, `AlertBanner`, `ForecastCard` |
| `/orcamentos` | CRUD Orçamentos + Alertas + Status | `BudgetCard`, `BudgetSummaryCard`, alert config section |
| `/rendimentos` | CRUD Rendimentos | Tabela + Modal formulário |
| `/contas` | CRUD Contas + Património | Grid cards + `NetWorthCard` |
| `/despesas-fixas` | CRUD Despesas Recorrentes | Tabela + cards resumo |
| `/login` | Login | Form email/password |
| `/register` | Registo | Form email/password |

### Fluxos Principais

1. **Registo Despesa (FASE 4 - Preview/Confirm)**:
   ```
   ExpenseForm (Texto/Foto/Manual)
     → previewDespesaTexto/Foto (IA extrai, verifica duplicados)
     → ExpensePreviewForm (user edita, re-verifica duplicados em debounce)
     → confirmarDespesa (grava na BD)
     → onCreated → atualiza lista
   ```

2. **Dashboard Carregamento**:
   ```
   Promise.all([
     obterResumoFinanceiro(periodo),
     obterResumoContas(),
     obterResumoHistorico(6),
     obterResumoDespesasFixas(),
     obterContas()
   ]) → KpiCards, Charts, NetWorthCard, FixedExpensesCard
   ```

3. **Edição/Exclusão Despesa (Dashboard)**:
   - `ExpenseTable` → `onEdit`/`onDelete` → Modal/Dialog → `editarDespesa`/`apagarDespesa` → `toast` + `carregarDashboard()` + `carregarDespesas()`

---

## 7. Problemas Conhecidos

### Hydration Mismatch
- **Header.tsx**: `mounted` state evita render do user email no SSR (localStorage só existe no client)
- **ExpenseForm/PreviewForm**: Client components ("use client"), sem SSR mismatch

### Infinite Render Loop (Corrigido)
- **DashboardPage**: `sortedExpenses` usa `useMemo` com sort estável (date → created_at → id)
- **ExpensePreviewForm**: `checkDuplicatesDebounced` usa `useCallback` + `useRef` para timeout

### CORS
- **Config**: `backend/app/config.py` → `cors_origins = "http://localhost:3000,http://localhost:3001"`
- **FastAPI**: `allow_credentials=True` + `allow_origins=settings.cors_origin_list` (não `*`)
- **Frontend**: `credentials: "include"` em todas as chamadas `apiFetch`

### TypeScript / Build
- **GlassPill/GlassButton**: `className` template literals com interpolação → TS OK
- **Dynamic imports**: Recharts components com `ssr: false` evita erros de `window` no servidor
- **Tailwind CSS 4**: `@utility` syntax obrigatória (classes CSS puras falhavam no Turbopack)

### Performance
- **Recharts**: Lazy-loaded via `next/dynamic` (não bloqueia First Paint)
- **Images**: Sem otimização automática (não usa `next/image`)
- **Bundle**: Sonner + Recharts são as dependências maiores

### Acessibilidade (Pendente)
- Skip link existe em `globals.css` (`.skip-link`) mas não renderizado no `layout.tsx`
- Focus-visible usa `ring` mas alguns botões custom podem não ter focus ring visível
- ARIA labels presentes na maioria dos botões de ação

### Backend
- **SQLAlchemy sync**: `Session` síncrono (não async) — pode bloquear event loop em carga alta
- **JWT secret**: Em `.env` (obrigatório em produção)
- **Rate limiting**: Não implementado
- **Testes**: Pytest em `backend/tests/` mas cobertura parcial

---

## 8. Estado Atual das FASEs

| Fase | Status | Descrição |
|------|--------|-----------|
| FASE 1-3 | ✅ Concluída | Base Next.js + API + Auth + CRUD básico |
| FASE 4 | ✅ Concluída | Preview/Confirm/Duplicados (ExpenseForm → ExpensePreviewForm) |
| FASE 5 | ✅ Concluída | Dashboard + Gráficos + KPIs + NetWorth + FixedExpenses |
| FASE 6.1 | ✅ Concluída | Revert redesign, auditoria, backup |
| FASE 6.2 | ✅ Concluída | Liquid Glass Refinement (spacing, radius, shadows) |
| FASE 6.3 | ✅ Concluída | Liquid Glass Real — `@utility` classes, ambient bg, tokens |
| **FASE 6.4** | ✅ **Concluída** | **Header grid-cols-3 centrado, GlassPill/GlassButton, aplicação em todas as páginas** |
| **FASE 6.6** | ✅ **Concluída** | **Header flex flex-wrap, glass-* tints (emerald/crimson/neutral), glass-glare, bar-* chart colors, badge-* category badges, liquid-control CTAs, ChatAssistant floating button, build passing** |
| **Mobile Polish** | ✅ **Concluída** | **Mobile nav accordion (no Sidebar), progressive scroll blur, translucent vignette, dynamic blur height, chatbot dense glass, blank space elimination** |
| **FASE 12 (US-18, US-19, US-20)** | ✅ **Concluída** | **Orçamentos (CRUD + progress bars), Alertas 80%/100%, Previsão média móvel 3M** |

---

## 9. Mobile Polish Details (Pós-FASE 6.6)

### Header — Mobile Navigation Accordion
- **Sidebar.tsx removido** — Header gere estado `isOpen` internamente
- **Hamburger button**: `md:hidden`, alterna ícone ☰/✕, `glass-pill` style
- **Collapsible area**: CSS Grid `grid-rows-[0fr]` → `grid-rows-[1fr]` + `opacity-0` → `opacity-100`
- **Critical**: Child wrapper tem `min-h-0 max-md:overflow-hidden` para colapso real
- **Auto-close**: On nav click + route change (`usePathname` effect)

### Header — Progressive Scroll Blur + Translucent Vignette
- **Trigger**: `window.scrollY > 12` OR `isOpen === true`
- **Layer**: Absolute `inset-x-0 top-0 -z-10`, `pointer-events-none`
- **Background**: `linear-gradient(to bottom, rgba(6,8,10,0.25) 0%, rgba(6,8,10,0.1) 60%, transparent)`
- **Backdrop**: `blur(16px) saturate(180%) brightness(0.92)`
- **Mask**: `linear-gradient(to bottom, black 0%, black 45%/60%, transparent)` — dissolves without hard edge
- **Text legibility**: `text-shadow: 0 1px 10px rgba(0,0,0,0.85)` on logo + user email

### Header — Dynamic Mobile Blur Height
| State | Mobile (`max-md:`) | Desktop (`md:`) |
|-------|-------------------|-----------------|
| Closed + scrolled | `h-20` (80px), mask 45% | `h-auto -bottom-6`, mask 60% |
| Open | `h-full -bottom-6`, mask 60% | `h-auto -bottom-6`, mask 60% |

### ChatAssistant — Mobile Dense Glass Blur
- **Mobile**: `max-md:bg-[#080b10]/82 max-md:backdrop-blur-2xl max-md:backdrop-saturate-150 max-md:border-white/20 max-md:shadow-[0_24px_60px_rgba(0,0,0,0.85)]`
- **Positioning**: `max-md:bottom-24` (clears floating button at `bottom-6`)
- **Desktop**: Preserved original `glass-card` light style

### Blank Space Elimination
- **Header padding**: `pt-4 pb-4 md:pt-6 md:pb-8` (was `mb-10 pt-6 pb-24`)
- **Grid child**: `min-h-0 max-md:overflow-hidden` for true CSS Grid collapse
- **Page spacing**: Consistent `space-y-[var(--space-section-gap-lg)]` (24px) — no excessive `pt-*`

---

## 10. Próximos Passos Sugeridos

1. **FASE 6.5** — Micro-interactions (anima, incanto): stagger entrance, hover states, loading skeletons
2. **FASE 7** — Acessibilidade completa (tempra): skip link renderizado no layout.tsx, focus rings consistentes, ARIA live regions para toasts/loading
3. **FASE 8** — Hardening (tempra): error boundaries, empty states melhorados, offline queue, i18n prep
4. **Backend**: Migrar para SQLAlchemy async, adicionar rate limiting, testes E2E
5. **Deploy**: Configurar `secure=True` cookies, `JWT_SECRET` forte, HTTPS, CORS production origins
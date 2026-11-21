# Monitor de Finanças

Aplicação web de gestão de finanças pessoais com extração automática de despesas por IA, dashboard interativo e chat assistente.

**Trabalho de Engenharia de Software II**

![CI](https://github.com/USER/monitor-financas/actions/workflows/test.yml/badge.svg)
![Next.js](https://img.shields.io/badge/Next.js-16.4-black)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14-blue)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC)

---

## Overview

O **Monitor de Finanças** permite:

- **Registar despesas** por **texto livre**, **foto de talão**, **extrato bancário (imagem)** ou **importação de extrato** (CSV/OFX)
- **Extração automática** de dados via **IA (Groq / llama-3.3-70b)** com revisão antes de gravar
- **Deteção de duplicados** (mesmo merchant + valor ±5% + data ±3 dias)
- **Gestão de perfil** — alterar password de forma segura
- **Exportação CSV** de despesas com filtros
- Gestão de **rendimentos**, **contas bancárias** e **despesas fixas recorrentes**
- **Dashboard** com KPIs, gráficos de evolução e sugestões de poupança
- **Chat assistente** com function calling (criar/listar/apagar despesas, consultar totais)
- **Multi-user** com isolamento de dados (JWT em cookie httpOnly + bcrypt)

---

## Screenshots

| Dashboard | Registar Despesa |
|:---:|:---:|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Registar](docs/screenshots/registar.png) |

| Contas & Património | Rendimentos |
|:---:|:---:|
| ![Contas](docs/screenshots/contas.png) | ![Rendimentos](docs/screenshots/rendimentos.png) |

| Despesas Fixas | Login |
|:---:|:---:|
| ![Despesas Fixas](docs/screenshots/despesas-fixas.png) | ![Login](docs/screenshots/login.png) |

> **Nota**: Adicione os screenshots na pasta `docs/screenshots/` antes de publicar.

---

## Stack

| Camada | Tecnologia | Versão |
|---|---|---|
| **Frontend** | Next.js (App Router) + TypeScript + Tailwind CSS 4 | 16.4.6 |
| **Backend** | Python + FastAPI + SQLAlchemy 2.0 (Core) | 3.13 / 0.115 / 2.0 |
| **Base de Dados** | PostgreSQL | 14 |
| **IA** | Groq (llama-3.3-70b) via OpenAI-compatible SDK | - |
| **Auth** | JWT em cookie httpOnly + bcrypt (passlib) | - |
| **Gráficos** | Recharts (lazy-loaded) | 3.10 |
| **Testes** | pytest (backend) + build/TypeScript (frontend) | - |
| **CI/CD** | GitHub Actions | - |

---

## Arquitetura

```mermaid
flowchart LR
  U[Utilizador] -->|Browser| FE[Next.js 16<br/>localhost:3000]
  FE -->|apiFetch<br/>credentials: include| BE[FastAPI<br/>localhost:8000]
  BE -->|JWT cookie| AUTH[Auth<br/>bcrypt + JWT]
  BE -->|SQLAlchemy Core| DB[(PostgreSQL 14)]
  BE -->|OpenAI SDK| AI[Groq<br/>llama-3.3-70b]
  BE -->|fallback| FB[Sugestões<br/>determinísticas]
```

### Princípios de Design

1. **Preview antes de Confirmar** — Nenhuma despesa é gravada sem revisão do utilizador
2. **Isolamento de dados** — Row-level security via `user_id` em todas as tabelas
3. **Liquid Glass UI** — Glassmorphism visionOS-style com tokens CSS, blur progressivo, ambient background
4. **Mobile-first responsive** — Accordion nav, blur adaptativo, chat denso em mobile
5. **Acessibilidade** — Skip link, focus-visible, ARIA labels, reduced motion

---

## Quick Start

### Pré-requisitos

- Docker + Docker Compose (recomendado)
- OU: Node.js 20+, Python 3.13+, PostgreSQL 14+

### Com Docker (Recomendado)

```bash
# Clonar
git clone https://github.com/USER/monitor-financas.git
cd monitor-financas

# Subir stack completa (frontend + backend + postgres)
docker compose up -d --build

# Aceder
# Frontend: http://localhost:3000
# Backend API: http://localhost:8000/docs
# Seed demo data (opcional):
docker compose exec backend python scripts/seed.py
```

### Desenvolvimento Local (Sem Docker)

```bash
# 1. PostgreSQL
createdb monitor_financas

# 2. Backend
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # Editar DATABASE_URL, JWT_SECRET, GROQ_API_KEY
alembic upgrade head  # Se usar migrations
python scripts/seed.py

uvicorn app.main:app --reload --port 8000

# 3. Frontend (novo terminal)
cd frontend
npm install
cp .env.example .env.local  # Editar NEXT_PUBLIC_API_URL
npm run dev

# Aceder: http://localhost:3000
```

### Credenciais Demo (após seed)

```
Email: demo@monitor.pt
Password: demo12345
```

---

## Estrutura do Projeto

```
monitor-financas/
├── frontend/                    # Next.js 16 App Router
│   ├── app/
│   │   ├── layout.tsx          # Root layout + Providers + AmbientFoggyLight
│   │   ├── globals.css         # Design tokens + @utility glass-* classes
│   │   ├── page.tsx            # Home: ExpenseForm + ExpenseList
│   │   ├── dashboard/page.tsx  # KPIs, gráficos, tabela, NetWorth
│   │   ├── rendimentos/        # CRUD Rendimentos
│   │   ├── contas/             # CRUD Contas + Património
│   │   ├── despesas-fixas/     # CRUD Recorrentes
│   │   ├── login/, register/   # Auth pages
│   │   └── Providers.tsx       # Header, ChatAssistant, Toaster
│   ├── components/
│   │   ├── ui/                 # GlassPill, GlassButton (primitivas)
│   │   ├── Header.tsx          # Sticky, accordion mobile, scroll blur
│   │   ├── ChatAssistant.tsx   # Floating + modal, mobile dense glass
│   │   ├── AmbientFoggyLight.tsx # Mouse-following volumetric fog
│   │   └── ...domain components
│   └── lib/api.ts              # apiFetch + types
│
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI + CORS + routers
│   │   ├── config.py           # Pydantic Settings (.env)
│   │   ├── db.py               # SQLAlchemy engine + get_db
│   │   ├── auth.py             # hash, verify, create_token
│   │   ├── deps.py             # get_current_user (JWT cookie)
│   │   ├── schemas.py          # Pydantic models
│   │   ├── ai.py               # extract_from_text/image (Groq)
│   │   └── routers/            # auth, expenses, incomes, accounts, recurring, summary, chat
│   └── scripts/seed.py         # Seed idempotente demo data
│
├── docker-compose.yml
├── README.md
└── .github/workflows/test.yml  # CI
```

---

## API Endpoints

### Auth (`/api/auth`)
| Método | Path | Descrição |
|---|---|---|
| POST | `/register` | Registo utilizador |
| POST | `/login` | Login → cookie httpOnly + JWT |
| POST | `/logout` | Apaga cookie |
| GET | `/me` | User atual (valida JWT) |
| PUT | `/password` | Alterar password (US-02) |

### Despesas (`/api/expenses`)
| Método | Path | Descrição |
|---|---|---|
| POST | `/preview/texto` | Preview IA (não grava) |
| POST | `/preview/foto` | Preview IA (não grava) |
| POST | `/extrato-imagem` | Preview IA de extrato bancário (US-06) |
| GET | `/check-duplicate` | Verifica duplicados |
| POST | `/confirm` | Confirma e grava |
| GET | `/` | Lista com filtros |
| GET | `/export` | Exportar CSV (US-23) |
| PUT | `/{id}` | Atualiza |
| DELETE | `/{id}` | Apaga |
| POST | `/extrato` | Upload CSV/OFX |

### Rendimentos (`/api/incomes`) — CRUD completo
### Contas (`/api/accounts`) — CRUD + summary + snapshot
### Despesas Fixas (`/api/recurring`) — CRUD + summary
### Resumos (`/api`) — `/resumo`, `/resumo-financeiro`, `/resumo-historico`

---

## Seed Data (Demo)

```bash
cd backend
source .venv/bin/activate
PYTHONPATH=. python scripts/seed.py
```

Cria utilizador `demo@monitor.pt` / `demo12345` com:
- 3 contas (Corrente 2500€, Poupança 5000€, Crédito 0€)
- 3 rendimentos mensais (2200€ cada, últimos 3 meses)
- 35-40 despesas realistas distribuídas por 6 categorias
- 3 despesas fixas (Renda 750€, Ginásio 30€, Seguro 480€/ano)

> **Idempotente**: corre quantas vezes quiser sem duplicar.

---

## Design System (FASE 6.6 + Mobile Polish)

### Tokens CSS (`:root`)
```css
--color-base: #0A0A0F;           /* Near-black */
--color-accent: #C0C0C8;         /* Metallic silver */
--color-positive: #30D158;       /* Green */
--color-negative: #FF453A;       /* Red */
--radius-xl: 26px;               /* Glass cards */
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
```

### Utilitários `@utility` (Tailwind 4)
| Classe | Uso |
|---|---|
| `glass-card` | Surface principal c/ radial highlight (`--mouse-x/--mouse-y`) |
| `glass-pill` | Nav/actions c/ `:hover` + `[data-active]` magnifier bubble |
| `glass-emerald/crimson/neutral` | Color tints semânticos |
| `glass-glare` | Specular overlay |
| `liquid-control` | Primary CTA (gradient + scale hover) |
| `bar-coral/silver/emerald` | Chart bars |
| `badge-*` | Category badges |

### Mobile Polish
- **Header**: Accordion nav (sem Sidebar), progressive scroll blur (trigger 12px), translucent vignette, dynamic blur height
- **ChatAssistant**: Dense frosted glass mobile (`backdrop-blur-2xl`, `bg-[#080b10]/82`), `bottom-24` clearance
- **Blank space**: Header `pt-4 pb-4`, grid child `min-h-0` para colapso real

---

## Acessibilidade (P0)

- ✅ Skip link (`.skip-link` em `globals.css`, renderizado no `layout.tsx`)
- ✅ Focus-visible consistente (`ring-2 ring-offset-2 ring-[var(--color-accent)]`)
- ✅ ARIA labels em botões, inputs, dialogs
- ✅ `prefers-reduced-motion` desativa animações
- ✅ Contraste WCAG AA (texto branco sobre base escura)

---

## Testes & CI

### Backend
```bash
cd backend
source .venv/bin/activate
pytest -v
```

### Frontend
```bash
cd frontend
npm run build   # TypeScript + Turbopack build
npm run lint    # ESLint
```

### GitHub Actions (`.github/workflows/test.yml`)
```yaml
# Corre em PRs para main
# - Backend: pytest + ruff
# - Frontend: build + lint
# - Docker build test
```

---

## Variáveis de Ambiente

### Backend (`.env`)
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/monitor_financas
JWT_SECRET=super-secret-change-in-production
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxx
CORS_ORIGINS=http://localhost:3000
```

### Frontend (`.env.local`)
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## Decisões Técnicas Relevantes

1. **SQLAlchemy Core (não ORM)** — SQL explícito, performance, controle total
2. **Cookie httpOnly + JWT** — Seguro contra XSS, CSRF via SameSite=Lax
3. **Preview/Confirm flow** — IA extrai → user valida → confirma (zero "alucinações" gravadas)
4. **Deduplicação ±5%/±3d** — Heurística conservadora, user decide no preview
5. **Tailwind CSS 4 `@utility`** — Classes CSS reais, zero runtime, compatível Turbopack
6. **Lazy-loaded Recharts** — `next/dynamic(ssr:false)` evita `window` no servidor
7. **Ambient background fixo** — Radial gradients em `#06080a`, não scroll
8. **Grid collapse mobile** — `grid-rows-[0fr]` + `min-h-0` no filho = 0px real

---

## Licença

Projeto académico — Engenharia de Software II.

---

## Autor

Desenvolvido como trabalho prático de **Engenharia de Software II**.
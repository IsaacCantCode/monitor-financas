# Monitor de Finanças

Aplicação web de gestão de finanças pessoais com extração automática de despesas por IA, dashboard interativo e chat assistente.

**Trabalho de Engenharia de Software II**

![CI](https://github.com/IsaacCantCode/monitor-financas/actions/workflows/test.yml/badge.svg)
![Next.js](https://img.shields.io/badge/Next.js-16.4-black)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED)
![License](https://img.shields.io/badge/License-Academic-lightgrey)

---

## 🌐 Deploy em Produção (Render + Neon)

| Serviço | URL | Notas |
|---|---|---|
| **Frontend** | https://monitor-frontend-bajr.onrender.com | Next.js 16 no Render Free tier |
| **Backend API** | https://monitor-backend-4wl0.onrender.com | FastAPI no Render Free tier |
| **API Docs (Swagger)** | https://monitor-backend-4wl0.onrender.com/docs | OpenAPI/Swagger UI |
| **Base de Dados** | Neon PostgreSQL | Serverless Postgres |

> **⚠️ Cold Start**: O Render Free tier hiberna serviços após 15 min de inatividade. O primeiro pedido pode demorar **~60-90 segundos** para "acordar" o serviço. Pedidos subsequentes são rápidos.

### Credenciais Demo (para portefólio)

```
Email: demo@monitor.pt
Password: demo12345
```

Dados pré-carregados: 3 contas, 3 rendimentos, ~39 despesas, 3 despesas fixas recorrentes.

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

| Dashboard (Desktop) | Dashboard (Mobile) |
|:---:|:---:|
| ![Dashboard](docs/screenshots/03-dashboard-desktop.png) | ![Dashboard Mobile](docs/screenshots/04-dashboard-mobile.png) |

| Login | Registo |
|:---:|:---:|
| ![Login](docs/screenshots/01-login.png) | ![Registo](docs/screenshots/02-register.png) |

| Contas & Património | Rendimentos |
|:---:|:---:|
| ![Contas](docs/screenshots/07-contas.png) | ![Rendimentos](docs/screenshots/06-rendimentos.png) |

| Despesas Fixas |
|:---:|
| ![Despesas Fixas](docs/screenshots/08-despesas-fixas.png) |

> **Nota**: Screenshots `05-chat.png` (chat assistente) e `09-registar.png` (form de registo de despesa) serão adicionados em breve. Extras disponíveis em `docs/screenshots/_unmatched/`: orçamentos, perfil.

---

## Stack

| Camada | Tecnologia | Versão |
|---|---|---|
| **Frontend** | Next.js (App Router) + TypeScript + Tailwind CSS 4 | 16.4.6 |
| **Backend** | Python + FastAPI + SQLAlchemy 2.0 (Core) | 3.13 / 0.115 / 2.0 |
| **Base de Dados** | PostgreSQL | 16 |
| **IA** | Groq (llama-3.3-70b) via OpenAI-compatible SDK | - |
| **Auth** | JWT em cookie httpOnly + bcrypt (passlib) | - |
| **Gráficos** | Recharts (lazy-loaded) | 3.10 |
| **Testes** | pytest (backend) + build/TypeScript (frontend) | - |
| **CI/CD** | GitHub Actions | - |
| **Containerização** | Docker + Docker Compose (multi-stage builds) | - |

---

## Arquitetura

```mermaid
flowchart LR
  U[Utilizador] -->|Browser| FE[Next.js 16<br/>localhost:3000]
  FE -->|apiFetch<br/>credentials: include| BE[FastAPI<br/>localhost:8000]
  BE -->|JWT cookie| AUTH[Auth<br/>bcrypt + JWT]
  BE -->|SQLAlchemy Core| DB[(PostgreSQL 16)]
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
- OU: Node.js 20+, Python 3.13+, PostgreSQL 16+

### Com Docker (Desenvolvimento / Demo Rápido)

```bash
# Clonar
git clone https://github.com/IsaacCantCode/monitor-financas.git
cd monitor-financas

# Subir stack completa (frontend + backend + postgres)
docker compose up -d --build

# Aceder
# Frontend: http://localhost:3000
# Backend API (Swagger): http://localhost:8000/docs
# Health check: http://localhost:8000/api/health

# Seed demo data (opcional - usa perfil 'seed'):
docker compose --profile seed run --rm seed
```

### Com Docker (Produção)

```bash
# 1. Preparar .env de produção
cp .env.example .env
# Editar obrigatoriamente:
#   ENVIRONMENT=production
#   JWT_SECRET=<openssl rand -hex 32>
#   GROQ_API_KEY=<chave real do console.groq.com>
#   CORS_ORIGINS=https://seu-dominio.com
#   POSTGRES_PASSWORD=<password forte>
#   NEXT_PUBLIC_API_URL=https://api.seu-dominio.com

# 2. Subir stack
docker compose -f docker-compose.yml up -d --build

# 3. Seed (se necessário - primeira vez)
docker compose --profile seed run --rm seed
```

> **⚠️ Importante para Produção**:
> - `ENVIRONMENT=production` ativa cookies `Secure; SameSite=None` — **requer HTTPS**
> - `CORS_ORIGINS` deve incluir exatamente o domínio do frontend (ex: `https://app.seu-dominio.com`)
> - `JWT_SECRET` deve ser único e forte (`openssl rand -hex 32`)
> - Use reverse proxy (nginx/Traefik) com TLS termination antes do container
> - `NEXT_PUBLIC_API_URL` deve apontar para a URL pública da API (ex: `https://api.seu-dominio.com`)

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
# alembic upgrade head  # Se usar migrations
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

## Docker Architecture

### Serviços (docker-compose.yml)

| Serviço | Imagem/Base | Porta | Descrição |
|---|---|---|---|
| `db` | `postgres:16-alpine` | 5432 | PostgreSQL com initdb (migrações SQL em `backend/sql/`) |
| `backend` | Multi-stage (Python 3.13-slim) | 8000 | FastAPI + Uvicorn, healthcheck via `/api/health` |
| `frontend` | Multi-stage (Node 20-alpine) | 3000 | Next.js standalone output, non-root user |
| `seed` | Mesmo que backend | — | Perfil opcional, executa `scripts/seed.py` |

### Detalhes de Build

**Backend (3 stages):**
1. `builder` — Instala dependências em `/app/.local` via pip `--prefix`
2. `runtime` — Copia `/app/.local` → `/usr/local`, código em `/app`, user `appuser`
3. `CMD` — `uvicorn app.main:app --host 0.0.0.0 --port 8000`

**Frontend (3 stages):**
1. `deps` — `npm ci` (cache de lockfile)
2. `builder` — `npm run build` (output: `standalone`)
3. `runner` — Copia `.next/standalone` + `.next/static`, user `nextjs`, `CMD ["node", "server.js"]`

### Health Checks

- **db**: `pg_isready -U ${POSTGRES_USER}`
- **backend**: `curl -f http://localhost:8000/api/health`
- **frontend**: Processo Node.js ativo (standalone server)

### Volumes Persistentes

- `postgres_data` — Dados PostgreSQL (`/var/lib/postgresql/data`)
- Migrações SQL: `./backend/sql` → `/docker-entrypoint-initdb.d` (read-only, executa na 1ª criação)

### Perfis (Profiles)

- `seed` — Serviço de seed (não sobe por defeito): `docker compose --profile seed run --rm seed`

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
# Via Docker (recomendado)
docker compose --profile seed run --rm seed

# Ou localmente
cd backend
source .venv/bin/activate
PYTHONPATH=. python scripts/seed.py
```

Cria utilizador `demo@monitor.pt` / `demo12345` com:
- **3 contas**: Corrente (2500€, asset), Poupança (5000€, asset), Cartão de Crédito (-500€, liability)
- **3 rendimentos mensais** (2200€ cada, últimos 3 meses, fonte: manual)
- **35-40 despesas** realistas distribuídas por 6 categorias (Alimentação, Transporte, Lazer, Saúde, Compras, Outros)
- **3 despesas fixas recorrentes**: Renda (750€/mês), Ginásio (30€/mês), Seguro Carro (480€/ano)

> **Idempotente**: corre quantas vezes quiser sem duplicar.
> **Dados realistas**: Merchants portugueses (Pingo Doce, Galp, Uber, Netflix, Farmácia Portuguesa, Zara, etc.), valores por categoria, notas aleatórias.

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

Todas as variáveis são definidas no ficheiro `.env` na raiz do projeto (copie de `.env.example`).

### Backend & Database

| Variável | Descrição | Exemplo Desenvolvimento | Exemplo Produção | Obrigatória |
|---|---|---|---|---|
| `POSTGRES_USER` | Utilizador PostgreSQL | `monitor` | `monitor` | Sim |
| `POSTGRES_PASSWORD` | Password PostgreSQL | `muda_isto_em_producao` | `<forte-aleatoria>` | Sim |
| `POSTGRES_DB` | Nome da base de dados | `monitor_financas` | `monitor_financas` | Sim |
| `JWT_SECRET` | Chave secreta JWT (openssl rand -hex 32) | `gera_com_openssl_rand_hex_32` | `<64-caracteres-hex>` | **Sim** |
| `JWT_ALGORITHM` | Algoritmo JWT | `HS256` | `HS256` | Sim |
| `JWT_EXPIRE_MINUTES` | Expiração token (minutos) | `1440` | `1440` | Sim |
| `GROQ_API_KEY` | Chave API Groq (console.groq.com) | `gsk_...` | `gsk_...` | Sim* |
| `CORS_ORIGINS` | Origens permitidas (vírgula-separadas) | `http://localhost:3000` | `https://app.seu-dominio.com` | Sim |
| `ENVIRONMENT` | Modo: `development` ou `production` | `development` | `production` | Sim |

* `GROQ_API_KEY` é opcional se não usar funcionalidades de IA (chat, extração de talões).

### Frontend (build-time via `docker-compose.yml` args)

| Variável | Descrição | Exemplo Desenvolvimento | Exemplo Produção |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | URL pública da API (usada no browser) | `http://localhost:8000` | `https://api.seu-dominio.com` |

> **Nota**: `NEXT_PUBLIC_API_URL` é injetada no build do Next.js via `docker-compose.yml` (arg de build). Em desenvolvimento local, use `.env.local` no frontend.

### Ficheiro `.env.example` completo

```env
# =============================================================================
# Monitor de Finanças - Variáveis de Ambiente
# Copie este ficheiro para .env e preencha os valores
# =============================================================================

# -----------------------------------------------------------------------------
# Base de Dados PostgreSQL
# -----------------------------------------------------------------------------
POSTGRES_USER=monitor
POSTGRES_PASSWORD=muda_isto_em_producao
POSTGRES_DB=monitor_financas

# -----------------------------------------------------------------------------
# Autenticação JWT
# Gere um segredo forte com: openssl rand -hex 32
# -----------------------------------------------------------------------------
JWT_SECRET=gera_com_openssl_rand_hex_32
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=1440  # 24 horas

# -----------------------------------------------------------------------------
# Ambiente (development|production)
# Em produção: cookies secure=True, samesite=none (requer HTTPS)
# -----------------------------------------------------------------------------
ENVIRONMENT=development

# -----------------------------------------------------------------------------
# IA (Groq - OpenAI compatible)
# Obtenha a chave em: https://console.groq.com
# -----------------------------------------------------------------------------
GROQ_API_KEY=gsk_obtem_em_console.groq.com

# -----------------------------------------------------------------------------
# CORS - Origens permitidas para chamadas do browser
# Separe múltiplas origens com vírgula
# -----------------------------------------------------------------------------
CORS_ORIGINS=http://localhost:3000

# -----------------------------------------------------------------------------
# Frontend - URL da API (usado no build do Next.js)
# Em Docker, use http://backend:8000 para comunicação interna
# -----------------------------------------------------------------------------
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
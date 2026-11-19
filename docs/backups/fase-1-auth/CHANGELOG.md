# Changelog — Fase 1: JWT Auth + Multi-User

**Versão:** 1.0.0  
**Data:** 2026-11-19  
**Commit:** `fase-1-auth` tag

---

## Added

### Backend

#### Auth Module
- `app/auth.py` — `hash_password`, `verify_password` (bcrypt via passlib), `create_access_token`, `decode_token` (JWT HS256)
- `app/deps.py` — `get_current_user` dependency (extrai user_id de cookie JWT httpOnly)
- `app/schemas.py` — `UserBase`, `UserCreate`, `UserOut`, `TokenWithUser` (Pydantic v2)

#### Auth Router (`app/routers/auth.py`)
- `POST /api/auth/register` — cria user, valida email único, password ≥ 8 chars
- `POST /api/auth/login` — OAuth2PasswordRequestForm, devolve access_token + **Set-Cookie httpOnly**
- `POST /api/auth/logout` — **delete_cookie** com flags iguais ao login (httponly, samesite, path)
- `GET /api/auth/me` — devolve user actual a partir do cookie

#### Database Migration (`sql/008_users_and_user_id.sql`)
- Tabela `users` (id, email unique, password_hash, created_at)
- User legacy `legacy@monitor-financas.local` para dados pré-existentes
- Coluna `user_id` FK → `users(id)` em: `expenses`, `incomes`, `accounts`, `recurring_expenses`, `net_worth_snapshots`
- População de `user_id` com user legacy
- `user_id` NOT NULL em todas as tabelas
- Índices compostos: `(user_id, expense_date DESC)`, `(user_id, category)`, `(user_id, income_date DESC)`, `(user_id, type)`, `(user_id, active)`, `(user_id, frequency)`, `(user_id, snapshot_date DESC)`
- Unique constraint: `net_worth_snapshots (user_id, snapshot_date)`

#### Routers Atualizados (todos com auth + filtro user_id)
- `app/routers/expenses.py` — CRUD texto/foto/extrato + listagem
- `app/routers/incomes.py` — CRUD rendimentos
- `app/routers/accounts.py` — CRUD contas + summary + snapshot
- `app/routers/recurring.py` — CRUD despesas fixas + summary
- `app/routers/summary.py` — `/resumo`, `/resumo-financeiro`, `/resumo-historico`
- `app/routers/chat.py` — Tools recebem `user_id`, fallback usa `user_id`

#### Configuração (`app/config.py`, `app/main.py`)
- Settings: `jwt_secret`, `jwt_algorithm`, `jwt_expire_minutes`
- CORS: `allow_credentials=True`, `allow_origins` explícitas (não `*`)

#### Testes (15 novos)
- `tests/conftest.py` — helper `_register_and_login`, fixtures `client_a`/`client_b`
- `tests/test_auth.py` — 11 testes (register, login, logout, me, protected)
- `tests/test_isolation.py` — 4 testes (expenses, delete, summary, incomes isolados)

### Frontend

#### API Layer (`lib/api.ts`)
- `apiFetch` wrapper com `credentials: "include"` (envia/recebe cookie httpOnly)
- Endpoints auth: `register`, `login` (form-urlencoded), `logout`, `me`

#### Auth Utilities (`lib/auth.ts`)
- `saveUser`, `getUser`, `clearUser` — localStorage apenas para user object (não token)

#### Pages
- `app/login/page.tsx` — Form email/password, validação client-side
- `app/register/page.tsx` — Form email/password/confirm, password ≥ 8, redirect login?registered=true

#### Middleware (`middleware.ts`)
- Protege todas as rotas exceto `/login`, `/register`
- Redireciona não-autenticados → `/login`
- Redireciona autenticados em `/login|/register` → `/`

#### Layout & Components
- `app/Providers.tsx` — Client component wrapper (Header, Sidebar, ChatAssistant)
- `app/layout.tsx` — Wrapper `Providers`
- `components/Header.tsx` — User email + logout (desktop), hamburger (mobile)
- `components/Sidebar.tsx` — Estado próprio `isOpen`, nav links, user + logout

---

## Changed

- `backend/requirements.txt` — Adicionado: `passlib[bcrypt]==1.7.4`, `bcrypt==4.0.1`, `python-jose[cryptography]==3.3.0`, `email-validator==2.1.0`
- `backend/app/main.py` — Inclui `auth.router`, CORS com credentials
- `frontend/app/register/page.tsx` — Refatorado para usar `useSearchParams` + `Suspense` (build estático Next.js 16)
- `frontend/components/Header.tsx` — Removido estado `sidebarOpen`, Sidebar gere próprio estado
- `frontend/components/Sidebar.tsx` — Estado interno `isOpen`, overlay, ESC para fechar, body overflow lock

---

## Fixed

- **Logout cookie deletion** — `JSONResponse` com `delete_cookie` flags idênticas ao login (httponly, samesite, path)
- **Next.js build** — `useSearchParams` em Client Component wrapped em `Suspense` para evitar erro de prerender
- **Header/Sidebar props** — Sidebar já não aceita `isOpen`/`onClose` props (estado interno)
- **CORS credentials** — Origins explícitas + `allow_credentials=true` para cookies cross-origin funcionarem

---

## Security

- JWT armazenado **apenas em cookie httpOnly** (não em localStorage)
- Passwords hasheadas com **bcrypt cost 12**
- Token expira em **24h** (configurável)
- **SameSite=lax** proteção CSRF
- **Isolamento multi-user ao nível da BD** — `WHERE user_id = :uid` em **todas** as queries/INSERTs/DELETEs
- CORS restrito a origins conhecidas

---

## Migration Notes

### Para aplicar em produção:
```bash
# 1. Correr migração
psql -d monitor -f backend/sql/008_users_and_user_id.sql

# 2. Verificar
psql -d monitor -c "\dt"  -- 6 tabelas + users
psql -d monitor -c "\d expenses"  -- user_id FK + índices

# 3. Restart backend (carrega novo router auth)
```

### Dados legacy
- Todos os dados existentes ficam associados ao user `legacy@monitor-financas.local`
- Password hash é placeholder — user legacy **não pode fazer login**
- Para migrar user real: registar novo user, dados legacy ficam acessíveis apenas se partilharem user_id (não recomendado)

---

## Test Results

```
backend/tests/test_ai.py ........ 6 passed
backend/tests/test_auth.py ........ 11 passed
backend/tests/test_isolation.py ... 4 passed
backend/tests/test_routes.py ...... 7 passed
===== 28 passed in ~3s =====
```

```
frontend: npm run build
✓ Compiled successfully
✓ TypeScript passed
✓ Generating static pages (10/10)
Route (app): /, /login, /register, /dashboard, /rendimentos, /contas, /despesas-fixas
```

---

## Files Modified/Created

### Backend (13 ficheiros)
```
backend/
├── requirements.txt                    # +4 deps
├── app/
│   ├── auth.py              [NEW]
│   ├── deps.py              [NEW]
│   ├── schemas.py           # +4 models
│   ├── config.py            # +3 JWT settings
│   ├── main.py              # +auth router, CORS credentials
│   └── routers/
│       ├── auth.py          [NEW]
│       ├── expenses.py      # auth + user_id
│       ├── incomes.py       # auth + user_id
│       ├── accounts.py      # auth + user_id
│       ├── recurring.py     # auth + user_id
│       ├── summary.py       # auth + user_id
│       └── chat.py          # tools + user_id
├── sql/
│   └── 008_users_and_user_id.sql  [NEW]
└── tests/
    ├── conftest.py          [NEW]
    ├── test_auth.py         [NEW]
    ├── test_isolation.py    [NEW]
    ├── test_ai.py           # unchanged
    └── test_routes.py       # +auth_client fixture, test_unauthenticated_returns_401
```

### Frontend (10 ficheiros)
```
frontend/
├── lib/
│   ├── api.ts       # rewritten (apiFetch + auth)
│   └── auth.ts      [NEW]
├── app/
│   ├── login/page.tsx        [NEW]
│   ├── register/page.tsx     [NEW]
│   ├── layout.tsx            # Providers wrapper
│   ├── Providers.tsx         [NEW]
│   └── middleware.ts         [NEW]
└── components/
    ├── Header.tsx     # user email + logout, no sidebar state
    ├── Sidebar.tsx    # internal state, overlay, ESC, body lock
    └── ChatAssistant.tsx  # unchanged (moved to Providers)
```

---

## Rollback Plan

Se necessário reverter:
```bash
git checkout main~1  # antes da tag fase-1-auth
# OU
git tag -d fase-1-auth
git push origin --delete fase-1-auth

# Base de dados: NÃO reverter migração 008 (destrutiva)
# Em vez disso, criar migração 009 para remover user_id se mesmo necessário
```
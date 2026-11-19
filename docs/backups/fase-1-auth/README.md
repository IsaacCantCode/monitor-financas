# Fase 1 — JWT Authentication + Multi-User

**Data:** 2026-11-19  
**Status:** ✅ Completo e testado (28/28 testes)  
**Branch:** `main`  
**Tag:** `fase-1-auth`

---

## Resumo

Implementação completa de autenticação JWT com cookies httpOnly e isolamento multi-user ao nível da base de dados. Todas as rotas protegidas, dados isolados por `user_id`.

---

## Backend (FastAPI + SQLAlchemy 2.0 Core)

### Novos ficheiros
| Ficheiro | Descrição |
|----------|-----------|
| `app/auth.py` | Hash bcrypt, JWT HS256 (create/decode) |
| `app/deps.py` | `get_current_user` — extrai user do cookie JWT |
| `app/routers/auth.py` | `POST /register`, `POST /login`, `POST /logout`, `GET /me` |
| `app/schemas.py` | `UserBase`, `UserCreate`, `UserOut`, `TokenWithUser` |
| `sql/008_users_and_user_id.sql` | Migração: tabela `users` + `user_id` FK em 6 tabelas |

### Routers atualizados (todos requerem auth + filtram por `user_id`)
- `app/routers/expenses.py` — CRUD + upload extrato
- `app/routers/incomes.py` — CRUD rendimentos
- `app/routers/accounts.py` — CRUD contas + summary + snapshot
- `app/routers/recurring.py` — CRUD despesas fixas + summary
- `app/routers/summary.py` — Agregações (resumo, financeiro, histórico)
- `app/routers/chat.py` — Tools passam `user_id` ao fallback

### Configuração
- `app/config.py` — `jwt_secret`, `jwt_algorithm`, `jwt_expire_minutes`
- `app/main.py` — CORS `allow_credentials=True`, origins explícitas

---

## Frontend (Next.js 16 + TypeScript + Tailwind)

### Novos ficheiros
| Ficheiro | Descrição |
|----------|-----------|
| `lib/api.ts` | Wrapper `apiFetch` com `credentials: "include"` + auth endpoints |
| `lib/auth.ts` | `saveUser`, `getUser`, `clearUser` (localStorage user only) |
| `app/login/page.tsx` | Form login email/password |
| `app/register/page.tsx` | Form register com validação |
| `middleware.ts` | Protege rotas, redireciona não-autenticados |
| `app/Providers.tsx` | Client component: Header + Sidebar + ChatAssistant |
| `components/Header.tsx` | User email + logout (desktop), hamburger (mobile) |
| `components/Sidebar.tsx` | Estado próprio (isOpen), nav + user + logout |

### Layout
- `app/layout.tsx` — Wrapper `Providers`
- Cookies httpOnly geridos pelo browser (não acessíveis a JS)

---

## Base de Dados (PostgreSQL)

### Migração `008_users_and_user_id.sql`
```sql
-- 1. Tabela users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User legacy para dados existentes
INSERT INTO users ... VALUES ('legacy@monitor-financas.local', placeholder_hash);

-- 3. Adicionar user_id a todas as tabelas
ALTER TABLE expenses ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE incomes ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE accounts ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE recurring_expenses ADD COLUMN user_id UUID REFERENCES users(id);
ALTER TABLE net_worth_snapshots ADD COLUMN user_id UUID REFERENCES users(id);

-- 4. Popular com user legacy
UPDATE expenses SET user_id = (SELECT id FROM users WHERE email = 'legacy@monitor-financas.local');
-- ... (todas as tabelas)

-- 5. NOT NULL
ALTER TABLE expenses ALTER COLUMN user_id SET NOT NULL;
-- ... (todas)

-- 6. Índices compostos (user_id + coluna)
CREATE INDEX idx_expenses_user_date ON expenses(user_id, expense_date DESC);
-- ... (todos)

-- 7. Unique constraint snapshots
ALTER TABLE net_worth_snapshots ADD CONSTRAINT net_worth_snapshots_user_date_unique UNIQUE (user_id, snapshot_date);
```

---

## Testes (28/28 ✅)

### `tests/test_routes.py` (7 originais)
- Health, text/photo expenses, AI failure, validation, **unauth 401**

### `tests/test_ai.py` (6 originais)
- Extração válida, categoria inválida → "Outros", data hoje, amount obrigatório, amount negativo, moeda não-EUR

### `tests/test_auth.py` (**11 novos**)
| Teste | Valida |
|-------|--------|
| `test_register_success` | 201, user sem password |
| `test_register_duplicate_email` | 400 |
| `test_register_short_password` | 400 (< 8 chars) |
| `test_register_invalid_email` | 422 (Pydantic) |
| `test_login_success` | 200 + cookie httpOnly + bearer |
| `test_login_wrong_password` | 401 |
| `test_login_unknown_email` | 401 |
| `test_me_with_valid_cookie` | 200, user |
| `test_me_without_cookie` | 401 |
| `test_logout_clears_cookie` | 204 → /me = 401 |
| `test_protected_endpoint_without_cookie` | 401 |

### `tests/test_isolation.py` (**4 novos**)
| Teste | Valida |
|-------|--------|
| `test_expenses_isolated_between_users` | A vê, B vê `[]` |
| `test_delete_other_user_expense_forbidden` | 403/404, dados de A intactos |
| `test_summary_isolated` | B's `/resumo` total = 0 |
| `test_income_isolated` | A vê, B vê `[]` |

### `tests/conftest.py`
- Helper `_register_and_login(client, email)` para fluxo real com cookies
- Fixtures `client_a`, `client_b` para isolamento

---

## Fluxo de Autenticação

```
1. REGISTER
   POST /api/auth/register {email, password}
   → 201 {id, email, created_at}

2. LOGIN
   POST /api/auth/login (form: username=email, password)
   → 200 {access_token, token_type, user}
   → Set-Cookie: token=<JWT>; HttpOnly; SameSite=lax; Path=/; Max-Age=86400

3. PROTECTED REQUESTS
   GET /api/expenses (cookie enviado automaticamente)
   → get_current_user decodifica JWT → user_id
   → Queries filtradas: WHERE user_id = :uid

4. LOGOUT
   POST /api/auth/logout
   → 204
   → Set-Cookie: token=""; Max-Age=0; HttpOnly; Path=/

5. ME
   GET /api/auth/me
   → 200 {id, email, created_at} ou 401
```

---

## Segurança

- ✅ **JWT em cookie httpOnly** — não acessível a XSS
- ✅ **SameSite=lax** — proteção CSRF básica
- ✅ **bcrypt (cost 12)** — hash de passwords
- ✅ **HS256** — assinatura simétrica
- ✅ **Expiração 24h** (configurável via `JWT_EXPIRE_MINUTES`)
- ✅ **CORS restrito** — `allow_credentials=True` + origins explícitas
- ✅ **Isolamento BD** — `WHERE user_id = :uid` em **todas** as queries

---

## Variáveis de Ambiente

### Backend (`.env`)
```env
GROQ_API_KEY=gsk_...
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=openai/gpt-oss-120b

DATABASE_URL=postgresql+psycopg2://user@localhost:5432/monitor
MAX_UPLOAD_MB=5
CORS_ORIGINS=http://localhost:3000,http://localhost:3001

JWT_SECRET=dev-secret-change-in-production-32chars-minimum
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=1440
```

### Frontend (`.env.local`)
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## Como Correr Localmente

```bash
# Backend
cd backend
source .venv/bin/activate
PYTHONPATH=. uvicorn app.main:app --reload --port 8000

# Frontend (outro terminal)
cd frontend
npm run dev

# Testes
cd backend && source .venv/bin/activate && PYTHONPATH=. pytest tests/ -v
```

---

## Próximos Passos (Fase 3)

- UI gestão transações (editar/apagar em lista)
- Confirmação modal antes de eliminar
- Formulários inline com validação
- Paginação / scroll infinito
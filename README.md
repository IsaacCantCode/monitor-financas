# Monitor Inteligente de Finanças Pessoais

Regista despesas tirando uma foto a um talão/extrato Multibanco ou escrevendo uma frase curta
(ex.: "Almoço 12.50€"). A IA extrai comerciante, valor, data e categoria, grava na base de dados
e mostra um gráfico dos gastos dos últimos 30 dias com sugestões de poupança.

## Estrutura

- `backend/`: API FastAPI (Python 3.11+), SQLAlchemy, Pydantic v2, testes com pytest
- `frontend/`: Next.js (App Router, TypeScript), Tailwind CSS, recharts
- `docker-compose.yml`: PostgreSQL local (opcional)

## 1. Pré-requisitos

- Python 3.11+, Node.js 18.18+ (ou 20+) e npm
- Uma chave da API OpenAI com créditos (ver nota de custos no fim)
- Docker (opcional, para PostgreSQL local) ou uma conta Supabase

## 2. Base de dados

**Opção A: Supabase (recomendada para deploy)**
1. Cria um projeto no Supabase (plano Free).
2. No SQL Editor, cola e executa o conteúdo de `backend/sql/schema.sql`.
3. Em *Project Settings → Database*, copia a *connection string* (modo Session pooler, porta 5432).
4. Usa-a como `DATABASE_URL` no `.env` do backend, acrescentando `?sslmode=require`.

**Opção B: PostgreSQL local com Docker**
```bash
docker compose up -d db
```
O `schema.sql` é aplicado automaticamente na primeira arrancada. Usa a `DATABASE_URL` por omissão do `.env.example`.

## 3. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # preenche OPENAI_API_KEY e DATABASE_URL
uvicorn app.main:app --reload
```

A API fica em http://localhost:8000 e a documentação interativa em http://localhost:8000/docs.

Se a base de dados for Docker e ainda não tiveres criado a tabela (volume já existente), executa:
```bash
docker compose exec db psql -U postgres -d monitor -f /docker-entrypoint-initdb.d/schema.sql
```

**Testes** (não fazem chamadas reais à OpenAI):
```bash
cd backend
pytest
```

## 4. Frontend

O `create-next-app` não aceita uma pasta que já tenha ficheiros, por isso cria a base numa pasta nova e junta o código desta entrega:

Passos:

```bash
npx create-next-app@latest frontend-base --typescript --tailwind --eslint --app --src-dir=false --import-alias "@/*" --use-npm
cp -r frontend/app frontend/components frontend/lib frontend/.env.local.example frontend-base/ 2>/dev/null
rm -rf frontend && mv frontend-base frontend
cd frontend
npm install recharts
cp .env.local.example .env.local               # confirma NEXT_PUBLIC_API_URL
npm run dev
```

Se preferires, faz a base com `create-next-app`, copia manualmente as pastas `app/`, `components/` e `lib/`
desta entrega para dentro dela (mantendo o `app/globals.css` gerado) e instala o `recharts`.

Abre http://localhost:3000. O backend tem de estar a correr para as ações funcionarem.

## 5. Variáveis de ambiente

| Serviço  | Variável              | Descrição                                              |
|----------|-----------------------|--------------------------------------------------------|
| backend  | `OPENAI_API_KEY`      | Chave da OpenAI (nunca a commits)                      |
| backend  | `DATABASE_URL`        | URL do PostgreSQL (Supabase ou local)                  |
| backend  | `MAX_UPLOAD_MB`       | Tamanho máximo das imagens (omissão 5)                 |
| backend  | `CORS_ORIGINS`        | Origens permitidas, separadas por vírgulas             |
| frontend | `NEXT_PUBLIC_API_URL` | URL do backend                                         |

## 6. Decisões técnicas

- **Sem ORM completo:** as consultas SQL estão em `text()` do SQLAlchemy. São poucas e assim o código fica legível.
- **Categoria inválida → "Outros"; data em falta → hoje; valor em falta → erro 422.** Nunca inventamos um montante.
- **Imagens não são guardadas:** a foto é processada em memória e só os dados estruturados são gravados.
- **Sem autenticação nesta versão.** Fica como próximo passo (ver abaixo).
- **Sugestões geradas a cada pedido de `/api/resumo`.** Simples e barato; se o custo crescer, convém guardar em cache.

## 7. Deploy

**Backend (Render ou Railway)**
- Build: `pip install -r requirements.txt`
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Variáveis: `OPENAI_API_KEY`, `DATABASE_URL`, `MAX_UPLOAD_MB`, `CORS_ORIGINS` (inclui o domínio do Vercel, ex. `https://monitor.vercel.app`)

**Frontend (Vercel)**
- Importa o repositório, define o *Root Directory* como `frontend`.
- Variável: `NEXT_PUBLIC_API_URL` com o URL do backend em produção.

## 8. Próximos passos

- Autenticação (utilizador por conta, linhas de despesas isoladas por utilizador)
- Edição e eliminação de despesas
- Cache das sugestões de poupança

## Nota de custos

Com `gpt-4o-mini`, uma extração de texto consome poucas centenas de tokens e uma foto de talão cerca de
alguns milhares (a imagem conta como tokens). Na prática, dezenas de registos por mês custam cêntimos.
Cada visita ao dashboard faz uma chamada extra para as sugestões. Os planos Free de Supabase, Render/Railway
e Vercel cobrem o uso pessoal.

## Lista de verificação manual

- [ ] `uvicorn app.main:app --reload` arranca sem erros e `/api/health` responde `{"ok": true}`
- [ ] `npm run dev` arranca sem erros e a página inicial carrega
- [ ] Registar "Almoço 12.50€" cria uma linha na tabela
- [ ] Enviar uma foto de talão (JPG/PNG) cria uma despesa
- [ ] Enviar um ficheiro de 6 MB ou um GIF recebe a mensagem de erro em português
- [ ] `/api/resumo` devolve totais e sugestões
- [ ] O dashboard mostra o gráfico com dados reais
- [ ] `pytest` passa sem chave da OpenAI válida
- [ ] Nenhuma chave aparece no código versionado (`git grep -i "sk-"`)

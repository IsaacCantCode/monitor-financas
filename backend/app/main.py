from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import expenses, summary, chat, incomes, accounts, recurring, auth, budgets, alerts, admin

app = FastAPI(title="Monitor Inteligente de Finanças Pessoais", version="0.1.0")

# CORS: só os domínios listados em CORS_ORIGINS podem chamar a API a partir do browser
# allow_credentials=True requer origins explícitas (não '*')
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(expenses.router, prefix="/api/expenses", tags=["despesas"])
app.include_router(incomes.router, prefix="/api", tags=["rendimentos"])
app.include_router(accounts.router, prefix="/api", tags=["contas"])
app.include_router(summary.router, prefix="/api", tags=["resumo"])
app.include_router(chat.router, prefix="/api", tags=["chat"])
app.include_router(recurring.router, prefix="/api", tags=["despesas-fixas"])
app.include_router(budgets.router, prefix="/api/budgets", tags=["orçamentos"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["alertas"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True}
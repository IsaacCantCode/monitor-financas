from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import expenses, summary

app = FastAPI(title="Monitor Inteligente de Finanças Pessoais", version="0.1.0")

# CORS: só os domínios listados em CORS_ORIGINS podem chamar a API a partir do browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(expenses.router, prefix="/api/expenses", tags=["despesas"])
app.include_router(summary.router, prefix="/api", tags=["resumo"])


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True}

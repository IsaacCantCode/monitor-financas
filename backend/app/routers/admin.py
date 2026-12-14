from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from ..db import get_db
from ..config import settings
import sys

router = APIRouter()


@router.post("/seed")
def run_seed(
    x_seed_token: str = Header(None, alias="X-Seed-Token"),
    db: Session = Depends(get_db),
):
    if not settings.seed_token:
        raise HTTPException(404, "Seed endpoint disabled")
    if x_seed_token != settings.seed_token:
        raise HTTPException(403, "Invalid seed token")

    sys.path.insert(0, "/app")
    try:
        from scripts.seed import seed
        seed()
        return {"ok": True, "message": "Seed executed"}
    except Exception as e:
        raise HTTPException(500, f"Seed failed: {e}")
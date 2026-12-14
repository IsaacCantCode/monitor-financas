from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..db import get_db
from ..auth import hash_password, verify_password, create_access_token
from ..deps import get_current_user
from ..schemas import UserCreate, UserOut, TokenWithUser, PasswordUpdate
from ..config import settings

router = APIRouter()


@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    existing = db.execute(
        text("SELECT id FROM users WHERE email = :email"),
        {"email": payload.email},
    ).mappings().first()
    if existing:
        raise HTTPException(400, "Email já registado")

    if len(payload.password) < 8:
        raise HTTPException(400, "Password deve ter pelo menos 8 caracteres")

    row = db.execute(
        text("""
            INSERT INTO users (email, password_hash)
            VALUES (:email, :password_hash)
            RETURNING id, email, created_at
        """),
        {
            "email": payload.email,
            "password_hash": hash_password(payload.password),
        },
    ).mappings().one()
    db.commit()
    return dict(row)


@router.post("/login", response_model=TokenWithUser)
def login(
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    row = db.execute(
        text("SELECT id, email, password_hash, created_at FROM users WHERE email = :email"),
        {"email": form_data.username},
    ).mappings().first()

    if row is None or not verify_password(form_data.password, row["password_hash"]):
        raise HTTPException(401, "Credenciais inválidas")

    if row is None or not verify_password(form_data.password, row["password_hash"]):
        raise HTTPException(401, "Credenciais inválidas")

    token = create_access_token(row["id"])

    response.set_cookie(
        key="token",
        value=token,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
        max_age=settings.jwt_expire_minutes * 60,
        path="/",
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(row["id"]),
            "email": row["email"],
            "created_at": row["created_at"],
        },
    }


@router.post("/logout", status_code=204)
def logout():
    response = JSONResponse(content={}, status_code=204)
    response.delete_cookie(
        key="token",
        path="/",
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )
    return response


@router.get("/me", response_model=UserOut)
def me(current_user: dict = Depends(get_current_user)):
    return current_user


@router.put("/password", status_code=204)
def update_password(
    payload: PasswordUpdate,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Verificar old_password
    row = db.execute(
        text("SELECT password_hash FROM users WHERE id = :id"),
        {"id": current_user["id"]},
    ).mappings().first()

    if not row or not verify_password(payload.old_password, row["password_hash"]):
        raise HTTPException(401, "Password atual incorreta")

    # Atualizar password
    new_hash = hash_password(payload.new_password)
    db.execute(
        text("UPDATE users SET password_hash = :hash WHERE id = :id"),
        {"hash": new_hash, "id": current_user["id"]},
    )
    db.commit()
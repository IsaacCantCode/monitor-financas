from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import text
from sqlalchemy.orm import Session
from jose import JWTError

from .db import get_db
from .auth import decode_token


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = request.cookies.get("token")
    if not token:
        raise credentials_exception

    try:
        user_id = decode_token(token)
    except JWTError:
        raise credentials_exception

    row = db.execute(
        text("""
            SELECT id, email, password_hash, created_at
            FROM users
            WHERE id = :id
        """),
        {"id": str(user_id)},
    ).mappings().first()

    if row is None:
        raise credentials_exception
    return dict(row)
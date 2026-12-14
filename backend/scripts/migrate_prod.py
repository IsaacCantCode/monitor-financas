#!/usr/bin/env python3
"""
Corre todas as migrações SQL contra a BD de produção (Neon).
Uso: python scripts/migrate_prod.py
Requer DATABASE_URL no ambiente (ou usa DATABASE_URL_UNPOOLED se disponível).
"""

import os
import glob
from sqlalchemy import create_engine, text

# Preferir unpooled (Neon pooled pode não gostar de DDL)
db_url = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
if not db_url:
    raise SystemExit("DATABASE_URL (ou DATABASE_URL_UNPOOLED) não definido")

print(f"Connecting to: {db_url.split('@')[0]}@...")  # não imprimir password
engine = create_engine(db_url)

# Excluir rollbacks/ - apenas ficheiros numerados em sql/
sql_files = sorted(glob.glob("sql/[0-9]*.sql"))
if not sql_files:
    raise SystemExit("Nenhum ficheiro SQL encontrado em sql/")

print(f"Encontrados {len(sql_files)} ficheiros SQL:")
for f in sql_files:
    print(f"  - {f}")

with engine.connect() as conn:
    for f in sql_files:
        print(f"\nRunning {f}...")
        with open(f, "r", encoding="utf-8") as fh:
            sql = fh.read()
        try:
            # Executar statement a statement (SQLAlchemy pode não gostar de múltiplos)
            conn.execute(text(sql))
            conn.commit()
            print(f"  ✅ OK")
        except Exception as e:
            print(f"  ❌ FAILED: {e}")
            conn.rollback()
            raise

print("\n✅ Todas as migrações correram com sucesso")
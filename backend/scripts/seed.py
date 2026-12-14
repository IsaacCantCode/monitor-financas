#!/usr/bin/env python3
"""
Seed script para Monitor de Finanças.
Idempotente: pode correr múltiplas vezes sem duplicar dados.
"""

import os
import sys
import random
from datetime import date, timedelta
from decimal import Decimal
from sqlalchemy import create_engine, text
from passlib.context import CryptContext

# Ensure app module is importable
sys.path.insert(0, '/app')

# Carregar configuração
from app.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
engine = create_engine(settings.database_url)

# Dados de seed
CATEGORIES = [
    "Alimentação",
    "Transporte",
    "Lazer",
    "Saúde",
    "Compras",
    "Outros"
]

MERCHANTS_BY_CATEGORY = {
    "Alimentação": [
        "Pingo Doce", "Continente", "Lidl", "Aldi", "Mercadona",
        "McDonald's", "Burger King", "KFC", "Subway", "Pizza Hut",
        "Starbucks", "Pastelaria Versailles", "Café Central"
    ],
    "Transporte": [
        "Galp", "Repsol", "BP", "Metro Lisboa", "Carris",
        "Uber", "Bolt", "Free Now", "Comboios de Portugal"
    ],
    "Lazer": [
        "Cinema NOS", "Cinema UCI", "Netflix", "Spotify", "Disney+",
        "Restaurante A Travessa", "Time Out Market", "Bairro do Avillez"
    ],
    "Saúde": [
        "Farmácia Portuguesa", "Well's", "Celeiro", "Clínica CUF",
        "Hospital da Luz", "Médis", "Multicare"
    ],
    "Compras": [
        "Zara", "H&M", "Decathlon", "Fnac", "Worten",
        "Amazon", "IKEA", "Leroy Merlin", "Bricomarché"
    ],
    "Outros": [
        "Renda", "Condomínio", "Electricidade (EDP)", "Águas (EPAL)",
        "MEO", "NOS", "Vodafone", "Seguro Auto", "Impostos"
    ]
}

NOTES_EXAMPLES = [
    "Almoço de trabalho",
    "Jantar com amigos",
    "Compras da semana",
    "Combustível",
    "Presente aniversário",
    "Consulta médica",
    "Medicamentos",
    "Subscrição mensal",
    "Reparação carro",
    None, None, None  # Mais None para variar
]


def get_or_create_user(conn):
    """Cria user demo se não existir, retorna user_id."""
    existing = conn.execute(
        text("SELECT id FROM users WHERE email = :e"),
        {"e": "demo@monitor.pt"}
    ).first()

    if existing:
        user_id = existing[0]
        print(f"✓ User demo já existe: {user_id}")
        return user_id

    row = conn.execute(
        text("""
            INSERT INTO users (email, password_hash)
            VALUES (:e, :p)
            RETURNING id
        """),
        {
            "e": "demo@monitor.pt",
            "p": pwd_context.hash("demo12345")
        }
    ).first()
    user_id = row[0]
    print(f"✓ User demo criado: {user_id}")
    return user_id


def get_or_create_accounts(conn, user_id):
    """Cria contas se não existirem, retorna dict name -> id."""
    accounts_data = [
        {"name": "Conta Corrente", "type": "corrente", "balance_inicial": 2500.00, "is_asset": True},
        {"name": "Poupança", "type": "poupanca", "balance_inicial": 5000.00, "is_asset": True},
        {"name": "Cartão de Crédito", "type": "credito", "balance_inicial": -500.0, "is_asset": False},
    ]

    account_ids = {}
    for acc in accounts_data:
        existing = conn.execute(
            text("SELECT id FROM accounts WHERE user_id = :u AND name = :n"),
            {"u": user_id, "n": acc["name"]}
        ).first()

        if existing:
            account_ids[acc["name"]] = existing[0]
            print(f"✓ Conta já existe: {acc['name']} ({existing[0]})")
        else:
            row = conn.execute(
                text("""
                    INSERT INTO accounts (user_id, name, type, balance_inicial, is_asset)
                    VALUES (:u, :n, :t, :b, :a)
                    RETURNING id
                """),
                {
                    "u": user_id,
                    "n": acc["name"],
                    "t": acc["type"],
                    "b": acc["balance_inicial"],
                    "a": acc["is_asset"]
                }
            ).first()
            account_ids[acc["name"]] = row[0]
            print(f"✓ Conta criada: {acc['name']} ({row[0]})")

    return account_ids


def seed_rendimentos(conn, user_id, account_ids):
    """Cria 3 rendimentos mensais nos últimos 3 meses."""
    conta_corrente_id = account_ids["Conta Corrente"]

    # Verificar se já existem
    existing = conn.execute(
        text("SELECT COUNT(*) FROM incomes WHERE user_id = :u"),
        {"u": user_id}
    ).scalar()

    if existing and existing >= 3:
        print(f"✓ Rendimentos já existem: {existing}")
        return

    today = date.today()
    for i in range(3):
        # Último dia do mês anterior, mês actual - i
        first_day_this_month = today.replace(day=1)
        last_day_prev_month = first_day_this_month - timedelta(days=1)
        income_date = last_day_prev_month.replace(day=25)  # Dia 25 do mês
        today = last_day_prev_month

        conn.execute(
            text("""
                INSERT INTO incomes (user_id, source, amount, currency, frequency, income_date, category, account_id)
                VALUES (:u, :s, :a, :c, :f, :d, :cat, :acc)
            """),
            {
                "u": user_id,
                "s": "manual",
                "a": 2200.00,
                "c": "EUR",
                "f": "mensal",
                "d": income_date,
                "cat": "Outros",
                "acc": conta_corrente_id
            }
        )
        print(f"  ✓ Rendimento: {income_date.strftime('%Y-%m')} - 2200€")


def seed_despesas(conn, user_id, account_ids):
    """Cria 35-40 despesas distribuídas pelos últimos 3 meses."""
    conta_corrente_id = account_ids["Conta Corrente"]
    cartao_id = account_ids["Cartão de Crédito"]

    # Verificar se já existem
    existing = conn.execute(
        text("SELECT COUNT(*) FROM expenses WHERE user_id = :u"),
        {"u": user_id}
    ).scalar()

    if existing and existing >= 35:
        print(f"✓ Despesas já existem: {existing}")
        return

    # Gerar despesas
    expenses_to_create = []
    num_expenses = random.randint(35, 40)
    today = date.today()

    for _ in range(num_expenses):
        # Data aleatória nos últimos 90 dias
        days_ago = random.randint(1, 90)
        expense_date = today - timedelta(days=days_ago)

        # Categoria e merchant
        category = random.choice(CATEGORIES)
        merchant = random.choice(MERCHANTS_BY_CATEGORY[category])

        # Valor realista por categoria
        if category == "Alimentação":
            amount = round(random.uniform(8, 80), 2)
        elif category == "Transporte":
            amount = round(random.uniform(5, 120), 2)
        elif category == "Lazer":
            amount = round(random.uniform(10, 100), 2)
        elif category == "Saúde":
            amount = round(random.uniform(10, 150), 2)
        elif category == "Compras":
            amount = round(random.uniform(15, 200), 2)
        else:  # Outros
            amount = round(random.uniform(20, 300), 2)

        # Conta: 70% conta corrente, 30% cartão
        account_id = conta_corrente_id if random.random() < 0.7 else cartao_id

        # Notas aleatórias (30% chance)
        notes = random.choice(NOTES_EXAMPLES)

        expenses_to_create.append({
            "user_id": user_id,
            "merchant": merchant,
            "amount": amount,
            "currency": "EUR",
            "category": category,
            "expense_date": expense_date,
            "account_id": account_id,
            "notes": notes,
            "source": "texto"  # Valid: foto, texto, chat, extrato
        })

    # Inserir em batch
    for exp in expenses_to_create:
        conn.execute(
            text("""
                INSERT INTO expenses (user_id, merchant, amount, currency, category, expense_date, account_id, notes, source)
                VALUES (:user_id, :merchant, :amount, :currency, :category, :expense_date, :account_id, :notes, :source)
            """),
            exp
        )

    print(f"✓ Despesas criadas: {len(expenses_to_create)}")


def seed_despesas_fixas(conn, user_id):
    """Cria despesas fixas/recorrentes."""
    from datetime import date, timedelta

    # start_date = 3 meses atrás para dar histórico
    start_date = date.today() - timedelta(days=90)

    fixed_expenses = [
        {"merchant": "Renda", "amount": 750.00, "frequency": "mensal", "category": "Outros", "start_date": start_date},
        {"merchant": "Ginásio", "amount": 30.00, "frequency": "mensal", "category": "Saúde", "start_date": start_date},
        {"merchant": "Seguro Carro", "amount": 480.00, "frequency": "anual", "category": "Transporte", "start_date": start_date},
    ]

    existing = conn.execute(
        text("SELECT COUNT(*) FROM recurring_expenses WHERE user_id = :u"),
        {"u": user_id}
    ).scalar()

    if existing and existing >= 3:
        print(f"✓ Despesas fixas já existem: {existing}")
        return

    for fe in fixed_expenses:
        conn.execute(
            text("""
                INSERT INTO recurring_expenses (user_id, merchant, amount, currency, frequency, category, start_date, active)
                VALUES (:u, :m, :a, :c, :f, :cat, :sd, true)
            """),
            {
                "u": user_id,
                "m": fe["merchant"],
                "a": fe["amount"],
                "c": "EUR",
                "f": fe["frequency"],
                "cat": fe["category"],
                "sd": fe["start_date"]
            }
        )
        print(f"  ✓ Despesa fixa: {fe['merchant']} - {fe['amount']}€ ({fe['frequency']})")


def seed():
    """Executa todo o seed."""
    print("\n=== Seed Monitor de Finanças ===\n")

    with engine.connect() as conn:
        # Transação implícita com context manager
        user_id = get_or_create_user(conn)
        account_ids = get_or_create_accounts(conn, user_id)
        seed_rendimentos(conn, user_id, account_ids)
        seed_despesas(conn, user_id, account_ids)
        seed_despesas_fixas(conn, user_id)

        conn.commit()
        print("\n=== Seed concluído com sucesso ===\n")

        # Resumo final
        stats = conn.execute(
            text("""
                SELECT
                    (SELECT COUNT(*) FROM users WHERE email = 'demo@monitor.pt') as users,
                    (SELECT COUNT(*) FROM accounts WHERE user_id = :u) as accounts,
                    (SELECT COUNT(*) FROM incomes WHERE user_id = :u) as incomes,
                    (SELECT COUNT(*) FROM expenses WHERE user_id = :u) as expenses,
                    (SELECT COUNT(*) FROM recurring_expenses WHERE user_id = :u) as recurring
            """),
            {"u": user_id}
        ).first()

        print(f"Resumo:")
        print(f"  User: {stats[0]}")
        print(f"  Contas: {stats[1]}")
        print(f"  Rendimentos: {stats[2]}")
        print(f"  Despesas: {stats[3]}")
        print(f"  Despesas Fixas: {stats[4]}")


if __name__ == "__main__":
    seed()
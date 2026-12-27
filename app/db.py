import os
from datetime import datetime, timezone
from uuid import uuid4

import sqlalchemy as sa

engine = sa.create_engine(os.getenv("DATABASE_URL", "sqlite:///telco.db"))
metadata = sa.MetaData()
accounts = sa.Table("accounts", metadata,
    sa.Column("id", sa.String, primary_key=True),
    sa.Column("plan", sa.Integer, nullable=False),
    sa.Column("proposal", sa.String),
    sa.Column("target", sa.Integer),
    sa.Column("expires", sa.Integer))
events = sa.Table("events", metadata,
    sa.Column("id", sa.Integer, primary_key=True),
    sa.Column("owner", sa.ForeignKey("accounts.id"), nullable=False),
    sa.Column("at", sa.String), sa.Column("action", sa.String),
    sa.Column("result", sa.String), sa.Column("reason", sa.String))
tickets = sa.Table("tickets", metadata,
    sa.Column("id", sa.String, primary_key=True),
    sa.Column("owner", sa.ForeignKey("accounts.id"), nullable=False),
    sa.Column("status", sa.String))


def new_account(conn):
    uid = uuid4().hex
    conn.execute(accounts.insert().values(id=uid, plan=100))
    return uid


def record(conn, uid, action, result, reason):
    conn.execute(events.insert().values(owner=uid, at=datetime.now(timezone.utc).isoformat(),
                                        action=action, result=result, reason=reason))


def history(conn, uid):
    query = sa.select(events).where(events.c.owner == uid).order_by(events.c.id.desc()).limit(50)
    return conn.execute(query).mappings().all()

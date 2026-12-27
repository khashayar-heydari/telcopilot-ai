import os
import secrets
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import jwt
import sqlalchemy as sa
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import agent, billing, db, service
from .firewall import allowed

KEY = os.getenv("JWT_SECRET") or secrets.token_urlsafe(48)


@asynccontextmanager
async def lifespan(app):
    db.metadata.create_all(db.engine)
    yield


app = FastAPI(title="TelcoPilot", lifespan=lifespan)


def identify(auth: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())]):
    try:
        data = jwt.decode(auth.credentials, KEY, algorithms=["HS256"],
                          options={"require": ["exp", "sub", "role"]})
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Ugyldig økt")
    with db.engine.connect() as conn:
        if not conn.scalar(sa.select(db.accounts.c.id).where(db.accounts.c.id == data["sub"])):
            raise HTTPException(401)
    return data


def customer(data=Depends(identify)):
    if data["role"] != "customer":
        raise HTTPException(403)
    return data["sub"]


@app.post("/api/session")
def session():
    with db.engine.begin() as conn:
        uid = db.new_account(conn)
    return {role: jwt.encode({"sub": uid, "role": role, "exp": int(time.time())+3600},
                             KEY, algorithm="HS256") for role in ["customer", "reviewer"]}


@app.get("/api/audit")
def audit(data=Depends(identify)):
    if not allowed(data["role"], "audit"):
        raise HTTPException(403)
    with db.engine.connect() as conn:
        return db.history(conn, data["sub"])


@app.get("/api/account")
def account(uid=Depends(customer)):
    with db.engine.connect() as conn:
        row = conn.execute(sa.select(db.accounts).where(db.accounts.c.id == uid)).one()
        tickets = conn.execute(sa.select(db.tickets.c.id, db.tickets.c.status)
                               .where(db.tickets.c.owner == uid)).mappings().all()
    return dict(plan=row.plan, price=billing.PLANS[row.plan], usage=billing.USAGE,
                invoices=billing.INVOICES, tickets=tickets, expires=row.expires,
                proposal=row.proposal if row.expires and row.expires > time.time() else None,
                target=row.target, cost=billing.PLANS.get(row.target),
                mode="OpenAI" if os.getenv("OPENAI_API_KEY") else "Lokal demo")


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=600)


@app.post("/api/chat")
def chat(body: Message, uid=Depends(customer)):
    action, context, source = agent.choose(body.message)
    declined = agent.declines(body.message)
    if declined and action != "deny":
        if action == "review":
            action = "invoice"
        elif action in {"compare", "unknown"}:
            action = "decline"
    # The keyword router guesses too eagerly. A language model's choice stands,
    # since switching still needs the customer's confirmation.
    elif source == "lokal" and action in {"compare", "review"} and not agent.wants_comparison(body.message):
        action = "invoice" if action == "review" else "unknown"
    with db.engine.begin() as conn:
        if declined or source in {"Oppsigelse", "Priser"}:
            service.withdraw(conn, uid)
        return service.run(conn, uid, action, context, source)


class TicketConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    confirmed: bool


@app.post("/api/ticket")
def ticket(body: TicketConfirmation, uid=Depends(customer)):
    if not body.confirmed:
        raise HTTPException(400, "Bekreftelse mangler")
    with db.engine.begin() as conn:
        result = service.create_ticket(conn, uid)
        if not result:
            raise HTTPException(409, "Ingen sak venter på bekreftelse")
        return result


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    proposal: str = Field(pattern="^[a-f0-9]{32}$")
    accept: bool


@app.post("/api/decision")
def decision(body: Decision, uid=Depends(customer)):
    with db.engine.begin() as conn:
        ok = service.decide(conn, uid, body.proposal, body.accept)
    if not ok:
        raise HTTPException(409, "Forslaget er utløpt eller ugyldig.")
    return {"reply": "Abonnementet er endret." if body.accept else "Forslaget er avbrutt."}


dist = Path(__file__).resolve().parents[1] / "web" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))

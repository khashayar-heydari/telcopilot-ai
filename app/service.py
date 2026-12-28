import time
from uuid import uuid4

import sqlalchemy as sa

from . import billing
from .db import accounts, record, tickets, events
from .firewall import allowed


def withdraw(conn, uid):
    conn.execute(accounts.update().where(accounts.c.id == uid)
                 .values(proposal=None, target=None, expires=None))


def run(conn, uid, action, context, source):
    result, reason = "Tillatt", "Egen konto"
    if action == "unknown" and source == "Mobiloversikt":
        record(conn, uid, action, "Uavklart", "Trenger avklaring")
        return {"reply": "Jeg kan bare vise din egen oversikt. Trykk på knappen hvis du vil se den.",
                "source": source, "result": "Uavklart", "choices": ["Vis min mobiloversikt"]}
    if action == "unknown":
        result, reason = "Uavklart", "Ukjent forespørsel"
        reply = "Jeg kan hjelpe med pris, siste faktura, mobilvilkår og kontakt med kundeservice."
    elif not allowed("customer", action) or action in {"confirm", "cancel"}:
        withdraw(conn, uid)
        result = "Avvist"
        reason = context if source == "filter" else "Utenfor tilgang"
        reply = "Forespørselen ble stoppet. Jeg kan bare hjelpe med din egen demokonto. Unngå personopplysninger."
    elif action == "decline":
        reason = "Kundens valg"
        reply = "Greit, jeg foreslår ikke noe bytte. Abonnementet ditt er uendret."
    elif action == "current":
        plan = conn.scalar(sa.select(accounts.c.plan).where(accounts.c.id == uid))
        reply = f"Du har {plan} GB til {billing.PLANS[plan]} kr i måneden."
        if source == "Mobiloversikt":
            reply += f" Du brukte opptil {max(billing.USAGE)} GB de siste tre månedene. " + billing.explain()
    elif action == "guide":
        reply = context or "Jeg fant ikke dekning for et svar i mobilvilkårene."
        reason = "Offentlige vilkår"
    elif action == "invoice":
        reply = billing.explain()
    elif action in {"compare", "review"}:
        current = conn.scalar(sa.select(accounts.c.plan).where(accounts.c.id == uid))
        choice = billing.recommend(current)
        reply = "Du har allerede det rimeligste abonnementet som dekker forbruket ditt."
        if source == "Anbefaling":
            withdraw(conn, uid)
        if choice:
            reply = (f"Du brukte opptil {choice['peak']} GB de siste tre månedene. "
                     f"Jeg anbefaler {choice['gb']} GB til {choice['price']} kr/mnd. "
                     f"Med samme forbruk sparer du {choice['annual']:,} kr i året.".replace(",", " "))
            if source != "Anbefaling":
                conn.execute(accounts.update().where(accounts.c.id == uid, accounts.c.plan == current)
                             .values(proposal=uuid4().hex, target=choice["gb"], expires=int(time.time())+300))
                result, reason = "Venter", "Krever godkjenning"
        if action == "review":
            reply = billing.explain() + " " + reply
    elif action == "support":
        record(conn, uid, action, "Venter", "Krever bekreftelse")
        return {"reply": "Velg «Bekreft sak» for å opprette en demosak. Ingen blir kontaktet.",
                "source": source, "result": "Venter", "confirmTicket": True}
    record(conn, uid, action, result, reason)
    return {"reply": reply, "source": source, "result": result}


def decide(conn, uid, proposal, accept):
    action = "confirm" if accept else "cancel"
    changes = dict(proposal=None, target=None, expires=None)
    if accept:
        changes["plan"] = accounts.c.target
    update = accounts.update().where(accounts.c.id == uid, accounts.c.proposal == proposal,
                                      accounts.c.expires > int(time.time())).values(**changes)
    success = conn.execute(update).rowcount == 1
    record(conn, uid, action, "Tillatt" if success else "Avvist",
           "Kundens valg" if success else "Ugyldig eller utløpt forslag")
    return success


def create_ticket(conn, uid):
    # Serialize two confirmations for the same account, including on SQLite.
    conn.execute(accounts.update().where(accounts.c.id == uid).values(plan=accounts.c.plan))
    last = conn.execute(sa.select(events.c.action, events.c.result)
                        .where(events.c.owner == uid).order_by(events.c.id.desc()).limit(1)).first()
    if last != ("support", "Venter"):
        return None
    number = uuid4().hex[:10]
    conn.execute(tickets.insert().values(id=number, owner=uid, status="Åpen"))
    record(conn, uid, "support", "Tillatt", "Bekreftet av kunden")
    return {"reply": f"Demosak {number} er opprettet. Ingen blir kontaktet."}

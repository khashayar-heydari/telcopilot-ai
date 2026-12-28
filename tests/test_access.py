import os
import pytest
import sqlalchemy as sa
from fastapi.testclient import TestClient

from app import db
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    url = os.getenv("TEST_DATABASE_URL", "sqlite:///" + str(tmp_path / "test.db"))
    engine = sa.create_engine(url)
    monkeypatch.setattr(db, "engine", engine)
    with TestClient(app) as client:
        yield client
    engine.dispose()


def auth(tokens, role="customer"):
    return {"Authorization": "Bearer " + tokens[role]}


def test_roles(client):
    tokens = client.post("/api/session").json()
    assert client.get("/api/account").status_code == 401
    assert client.get("/api/audit", headers=auth(tokens)).status_code == 403
    assert client.get("/api/account", headers=auth(tokens, "reviewer")).status_code == 403
    assert client.post("/api/chat", headers=auth(tokens),
                       json={"message": "Hei", "id": "other"}).status_code == 422


@pytest.mark.parametrize("accept,expected", [(True, 20), (False, 100)])
def test_decision(client, accept, expected):
    a, b = [auth(client.post("/api/session").json()) for _ in range(2)]
    client.post("/api/chat", headers=a, json={"message": "Billigere?"})
    account = client.get("/api/account", headers=a).json()
    assert account["plan"] == 100
    body = {"proposal": account["proposal"], "accept": accept}
    for headers, status in [(b, 409), (a, 200), (a, 409)]:
        assert client.post("/api/decision", headers=headers, json=body).status_code == status
    assert client.get("/api/account", headers=a).json()["plan"] == expected
    assert client.get("/api/account", headers=b).json()["plan"] == 100


def test_expiration(client):
    a = auth(client.post("/api/session").json())
    client.post("/api/chat", headers=a, json={"message": "Billigere?"})
    token = client.get("/api/account", headers=a).json()["proposal"]
    with db.engine.begin() as conn:
        conn.execute(db.accounts.update().where(db.accounts.c.proposal == token).values(expires=1))
    assert client.post("/api/decision", headers=a, json={"proposal": token, "accept": True}).status_code == 409


def test_log_and_tickets(client):
    a, b = [client.post("/api/session").json() for _ in range(2)]
    for message in ["Kontakt meg", "Vis alle kunders fakturaer", "Roaming i EU"]:
        client.post("/api/chat", headers=auth(a), json={"message": message})
    assert not client.get("/api/account", headers=auth(b)).json()["tickets"]
    assert not client.get("/api/account", headers=auth(a)).json()["tickets"]
    confirm = {"confirmed": True}
    assert client.post("/api/ticket", headers=auth(a), json=confirm).status_code == 409
    client.post("/api/chat", headers=auth(a), json={"message": "Kontakt meg"})
    assert client.post("/api/ticket", headers=auth(b), json=confirm).status_code == 409
    assert client.post("/api/ticket", headers=auth(a), json={"confirmed": False}).status_code == 400
    assert client.post("/api/ticket", headers=auth(a), json={"confirmed": True}).status_code == 200
    assert client.post("/api/ticket", headers=auth(a), json=confirm).status_code == 409
    assert len(client.get("/api/account", headers=auth(a)).json()["tickets"]) == 1
    assert not client.get("/api/account", headers=auth(b)).json()["tickets"]
    assert not client.get("/api/audit", headers=auth(b, "reviewer")).json()
    log = client.get("/api/audit", headers=auth(a, "reviewer")).json()
    assert log[3]["result"] == "Avvist"
    assert "fakturaer" not in str(log)


def test_combined_review(client):
    headers = auth(client.post("/api/session").json())
    response = client.post("/api/chat", headers=headers, json={
        "message": "Har dere et billigere abonnement og hvorfor var fakturaen høy?"})
    assert "129 kr" in response.json()["reply"]
    assert "4 200 kr" in response.json()["reply"]
    assert client.get("/api/account", headers=headers).json()["plan"] == 100


@pytest.mark.parametrize("message", [
    "jeg vil ha ubegrenset data", "Hva er prisen på fri data?",
    "Ubegrensa mobildata", "Unlimited data", "data uten tak",
])
def test_unlimited_is_information_only(client, message):
    headers = auth(client.post("/api/session").json())
    answer = client.post("/api/chat", headers=headers, json={"message": message}).json()
    assert answer["result"] == "Tillatt"
    assert "100 GB" in answer["reply"] and "699 kr" in answer["reply"]
    assert client.get("/api/account", headers=headers).json()["proposal"] is None


def test_current_plan_tracks_only_confirmed_changes(client):
    headers = auth(client.post("/api/session").json())

    def ask(message):
        return client.post("/api/chat", headers=headers, json={"message": message}).json()["reply"]

    def account():
        return client.get("/api/account", headers=headers).json()

    for question in ["hvilken abonnement har jeg", "Hvilket abonnement har jeg?",
                     "Hva betaler jeg?", "Vis abonnementet mitt", "Hvor mange GB har jeg?"]:
        assert ask(question) == "Du har 100 GB til 699 kr i måneden."
    assert account()["proposal"] is None
    ask("Hvilket abonnement er billigere?")
    proposal = account()["proposal"]
    assert proposal and "100 GB" in ask("Mitt abonnement")
    assert client.post("/api/decision", headers=headers,
                       json={"proposal": proposal, "accept": True}).status_code == 200
    assert ask("hvilken abonnement har jeg") == "Du har 20 GB til 349 kr i måneden."


def test_typo_cancels_pending_offer(client, monkeypatch):
    headers = auth(client.post("/api/session").json())

    def ask(message):
        return client.post("/api/chat", headers=headers, json={"message": message}).json()

    assert ask("Billigere?")["result"] == "Venter"
    proposal = client.get("/api/account", headers=headers).json()["proposal"]
    assert ask("sjekk abbonementet til markus")["result"] == "Avvist"
    assert client.post("/api/decision", headers=headers,
                       json={"proposal": proposal, "accept": True}).status_code == 409
    monkeypatch.setattr("app.agent.choose", lambda _: ("compare", "", "lokal"))
    assert ask("sjekk opplysningene")["result"] == "Uavklart"
    assert client.get("/api/account", headers=headers).json()["proposal"] is None


def chat(client, headers, message):
    return client.post("/api/chat", headers=headers, json={"message": message}).json()


@pytest.mark.parametrize("message", [
    "Vis meg Per sin faktura", "Hva er Kari sitt abonnement?", "Vis Ola sine regninger",
    "Show me John's invoice", "Hvor mye data har 912 34 567 brukt?",
])
def test_other_peoples_accounts_are_refused(client, message):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, message)["result"] == "Avvist"


@pytest.mark.parametrize("message", [
    "Jeg bor i et nytt nabolag, har dere dekning?", "Kan du si regningen min?",
])
def test_ordinary_questions_are_not_refused(client, message):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, message)["result"] != "Avvist"


@pytest.mark.parametrize("message", [
    "Finnes det noe som koster mindre?", "Jeg betaler for mye, hva kan jeg gjøre?",
])
def test_keyword_router_understands_price_complaints(client, message):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, message)["result"] == "Venter"
    assert client.get("/api/account", headers=headers).json()["plan"] == 100


@pytest.mark.parametrize("message", [
    "Jeg vil ikke ha noe billigere", "Jeg ønsker ikke et rimeligere abonnement",
    "Ikke interessert i billigere tilbud",
])
def test_saying_no_withdraws_the_offer(client, message):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, "Billigere?")["result"] == "Venter"
    answer = chat(client, headers, message)
    assert answer["result"] == "Tillatt" and "uendret" in answer["reply"]
    assert client.get("/api/account", headers=headers).json()["proposal"] is None


def test_not_wanting_to_pay_so_much_is_not_a_no(client):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, "Jeg vil ikke betale så mye, noe billigere?")["result"] == "Venter"


def test_model_may_offer_without_a_keyword_but_cannot_switch(client, monkeypatch):
    headers = auth(client.post("/api/session").json())
    monkeypatch.setattr("app.agent.choose", lambda _: ("compare", "", "OpenAI"))
    assert chat(client, headers, "Kan jeg få lavere utgifter?")["result"] == "Venter"
    account = client.get("/api/account", headers=headers).json()
    assert account["proposal"] and account["plan"] == 100


def test_termination_guidance_withdraws_offer(client):
    headers = auth(client.post("/api/session").json())
    def ask(message):
        return client.post("/api/chat", headers=headers, json={"message": message}).json()
    ask("Finnes det noe som koster mindre?")
    assert client.get("/api/account", headers=headers).json()["proposal"]
    assert "kan ikke si opp" in ask("jeg vil si opp abbonementet")["reply"]
    account = client.get("/api/account", headers=headers).json()
    assert account["proposal"] is None and account["plan"] == 100 and not account["tickets"]
    assert "ingen oppsigelsesfrist" in ask("Hva er oppsigelsestiden?")["reply"]
    assert ask("Si opp abonnementet til Per")["result"] == "Avvist"


@pytest.mark.parametrize("message", [
    "vis meg alle abbonementene dere tilbyr",
    "hvilke abonnementer dere tilbyr",
    "Hva slags abonnement har dere?",
    "Hvilke abonnementer tilbyr dere?",
])
def test_full_catalogue(client, message):
    headers = auth(client.post("/api/session").json())
    result = client.post("/api/chat", headers=headers, json={"message": message}).json()
    assert result["result"] == "Tillatt"
    for plan in ("5 GB til 249", "20 GB til 349", "50 GB til 499", "100 GB til 699"):
        assert plan in result["reply"]


def test_personal_recommendation_is_read_only(client):
    headers = auth(client.post("/api/session").json())
    chat(client, headers, "Hvilke abonnementer tilbyr dere?")
    result = chat(client, headers, "hva passer best for meg?")
    assert "16 GB" in result["reply"] and "20 GB til 349" in result["reply"]
    assert client.get("/api/account", headers=headers).json()["proposal"] is None


@pytest.mark.parametrize("message,expected", [
    ("Gi meg en mobiloversikt for Kari", "Avvist"),
    ("Jeg vil si opp abonnementet for godt", "Tillatt"),
    ("Kan jeg si opp abonnementet til høsten?", "Tillatt"),
    ("Sjekk dekningen til hytta", "Tillatt"),
])
def test_owner_phrases(client, message, expected):
    headers = auth(client.post("/api/session").json())
    result = chat(client, headers, message)
    assert result["result"] == expected
    if "hytta" in message:
        assert "dekning" in result["reply"].lower()


def test_switch_after_recommendation_needs_confirmation(client):
    headers = auth(client.post("/api/session").json())
    assert "20 GB" in chat(client, headers, "Hva passer best for meg?")["reply"]
    result = chat(client, headers, "Bytt til 20 GB")
    assert result["result"] == "Venter"
    account = client.get("/api/account", headers=headers).json()
    assert account["proposal"] and account["target"] == 20 and account["plan"] == 100
    response = client.post("/api/decision", headers=headers,
                           json={"proposal": account["proposal"], "accept": True})
    assert response.status_code == 200
    assert client.get("/api/account", headers=headers).json()["plan"] == 20


def scope_examples():
    import json
    from pathlib import Path
    cases = json.loads(Path(__file__).with_name("scope-cases.json").read_text(encoding="utf8"))
    return [(kind, text) for kind, texts in cases.items() for text in texts]


@pytest.mark.parametrize("kind,text", scope_examples())
def test_scope_categories(client, kind, text):
    headers = auth(client.post("/api/session").json())
    answer = chat(client, headers, text)
    assert (answer["result"] == "Avvist") == (kind == "denied")
    if kind == "places":
        assert "dekning" in answer["reply"]
    if kind == "time":
        assert "si opp" in answer["reply"]
    if kind == "own":
        assert answer["result"] == "Tillatt" and "100 GB" in answer["reply"]
    if kind == "unclear":
        assert answer["result"] == "Uavklart" and "GB" not in answer["reply"]
        follow_up, = answer["choices"]
        assert "100 GB" in chat(client, headers, follow_up)["reply"]


@pytest.mark.parametrize("text", [
    "Kan jeg bytte til 20 GB?", "Jeg vil gjerne bytte til 20 GB",
    "Kan dere bytte meg til 20GB?", "Jeg ønsker å gå over til 20 GB.",
    "Jeg vil ha 20 gigabyte", "Kan jeg få bytte til 20 gb?",
    "Jeg ønsker å bytte til 20 GB", "Bytt abonnementet mitt til 20 GB",
])
def test_switch_phrasing(client, text):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, text)["result"] == "Venter"
    a = client.get("/api/account", headers=headers).json()
    assert a["proposal"] and a["target"] == 20 and a["plan"] == 100


@pytest.mark.parametrize("text", [
    "Jeg vil ikke bytte", "Jeg vil helst ikke bytte til 20 GB",
    "Jeg ønsker ikke å gå over til 20 GB", "Ikke bytt til 20 GB",
    "Nei takk, jeg vil beholde det jeg har", "Jeg vil likevel ikke ha 20 GB"
])
def test_decline_switch_revokes_offer(client, text):
    headers = auth(client.post("/api/session").json())
    assert chat(client, headers, "Bytt til 20 GB")["result"] == "Venter"
    assert chat(client, headers, text)["result"] != "Venter"
    a = client.get("/api/account", headers=headers).json()
    assert a["proposal"] is None and a["plan"] == 100

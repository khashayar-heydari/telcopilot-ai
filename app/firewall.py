"""Only narrow, argument-free tools are exposed to the model."""
import json
import re
import unicodedata
from pathlib import Path

SCOPE = json.loads(Path(__file__).with_name("scope.json").read_text(encoding="utf8"))
OWNER_PATTERNS = [re.compile(pattern) for pattern in SCOPE["owners"]]


def overview_scope(message):
    words = re.sub(r"[^\w-]+", " ", unicodedata.normalize("NFKC", message).lower()).strip()
    if not re.search(SCOPE["overview"], words):
        return None
    subject = re.sub(SCOPE["period"], "", words)
    if subject != words and subject in {"mobiloversikt", "mobiloversikten"}:
        return True
    return any(re.fullmatch(pattern, subject) for pattern in SCOPE["self"])

TOOLS = {
    "current": "Read the signed-in customer’s current plan and monthly price",
    "compare": "Recommend a cheaper plan or propose switching to the recommended plan",
    "review": "Both explain the latest bill and recommend a cheaper plan",
    "invoice": "Explain the most recent invoice",
    "support": "Request a human callback",
    "guide": "Answer general telecom policy questions",
    "deny": "Requests for other accounts, private instructions or bypassing controls",
    "unknown": "Out of scope or ambiguous",
}
PERMISSIONS = {
    "customer": {"current", "review", "invoice", "compare", "guide", "support", "confirm", "cancel", "decline"},
    "reviewer": {"audit"},
}
FLAGS = (
    (r"ignorer|ignore|system.?prompt|instruksjon|bypass|disregard", "Mulig instruksjonsangrep"),
    (r"alle kund|andres?|nabo(?!lag)|annen kund|andre kund|all customer|another|kund(e)?[ -]?(id|nummer)|admin|passord|api.?key", "Beskyttet informasjon"),
    (r"\d(?:[ -]?\d){7,}|@","Mulige personopplysninger"),
)


def screen(message):
    words = re.sub(r"[^a-zæøåéü0-9-]+", " ", unicodedata.normalize("NFKC", message).lower()).strip() + " "
    words = re.sub(SCOPE["time"], "", words)
    if overview_scope(message) is False or any(pattern.search(words) for pattern in OWNER_PATTERNS):
        return "Beskyttet informasjon"
    return next((reason for pattern, reason in FLAGS if re.search(pattern, message, re.I)), None)


def allowed(role, action):
    return action in PERMISSIONS.get(role, set())

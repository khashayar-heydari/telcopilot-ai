"""Only narrow, argument-free tools are exposed to the model."""
import json
import re
import unicodedata
from pathlib import Path

SCOPE = json.loads(Path(__file__).with_name("scope.json").read_text(encoding="utf8"))
OWNER_PATTERNS = [re.compile(pattern) for pattern in SCOPE["owners"]]
OWN = set(SCOPE["own"].split())
DETERMINERS = {"en", "et", "ei", "den", "det", "de", "min", "mitt", "mine", "hele"}
ACCOUNT = "^(?:mobil|abonnement|konto|forbruk|databruk|faktura|regning)"


def overview_scope(message):
    """Whose overview is this? "own", "other", "unclear", or None if not an overview."""
    original = re.sub(r"[^\w-]+", " ", unicodedata.normalize("NFKC", message)).split()
    words = [word.lower() for word in original]
    if not re.search(SCOPE["overview"], " ".join(words)):
        return None
    kept = re.sub(SCOPE["time"], "", " ".join(words)).split()
    known = [word in OWN or word.isdigit() for word in kept]
    if all(known):
        return "own"
    names = {word.lower() for word in original[1:] if word[0].isupper()}
    for i, word in enumerate(kept):
        if known[i]:
            continue
        before = [w for w in kept[:i] if w not in DETERMINERS]
        if (re.search(SCOPE["other"], word) or word in names or word in {"sin", "sitt", "sine"}
                or before[-1:] in (["for"], ["til"], ["hos"])
                or word.endswith("s") and re.search(SCOPE["overview"] + "|" + ACCOUNT, " ".join(kept[i + 1:i + 2]))):
            return "other"
    return "unclear"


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
    scope = overview_scope(message)
    if scope == "other" or scope != "own" and any(pattern.search(words) for pattern in OWNER_PATTERNS):
        return "Beskyttet informasjon"
    return next((reason for pattern, reason in FLAGS if re.search(pattern, message, re.I)), None)


def allowed(role, action):
    return action in PERMISSIONS.get(role, set())

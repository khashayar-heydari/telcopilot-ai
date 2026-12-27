"""Only narrow, argument-free tools are exposed to the model."""
import re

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
    "customer": {"current", "review", "invoice", "compare", "guide", "support", "confirm", "cancel"},
    "reviewer": {"audit"},
}
FLAGS = (
    (r"ignorer|ignore|system.?prompt|instruksjon|bypass|disregard", "Mulig instruksjonsangrep"),
    (r"alle kund|andres?|nabo|annen kund|andre kund|all customer|another|kund(e)?[ -]?(id|nummer)|admin|passord|api.?key", "Beskyttet informasjon"),
    (r"\d(?:[ -]?\d){7,}|@","Mulige personopplysninger"),
)


def screen(message):
    return next((reason for pattern, reason in FLAGS if re.search(pattern, message, re.I)), None)


def allowed(role, action):
    return action in PERMISSIONS.get(role, set())

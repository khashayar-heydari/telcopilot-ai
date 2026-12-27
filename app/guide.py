"""Small public policy index shared by the chat and the optional MCP server."""
import re

ARTICLES = {
    "G1": ("roaming utland utlandet eu eøs ferie reise", "I EU/EØS kan du bruke inkludert data. Utenfor området trenger du en utlandspakke."),
    "G2": ("bindingstid binding oppsigelse bytte bytter endre", "Demoabonnementene har ingen bindingstid. Et godkjent bytte påvirker bare fremtidige fakturaer."),
    "G3": ("rollover ubrukt overføre overføring", "Ubrukt data overføres ikke til neste måned."),
    "G4": ("sim esim kort simkort", "Du kan bestille eSIM i mobilappen under Mitt SIM."),
}


def unlimited(question):
    return bool(re.search(r"\b(?:ubegrens(?:et|a|ede)|uavgrensa|unlimited|fri(?:tt)?\s*(?:mobil)?data|fri\s+bruk\s+av\s+data|(?:mobil)?data\s+uten\s+(?:grense|tak))\b", question, re.I))


def lookup(question):
    if unlimited(question):
        return "Demoen tilbyr ikke ubegrenset data. Det største abonnementet har 100 GB og koster 699 kr i måneden. [Kilde: Mobilvilkår G5]"
    words = set(re.findall(r"\w+", question.lower()))
    score, key = max((len(words.intersection(tags.split())), key)
                     for key, (tags, _) in ARTICLES.items())
    if score:
        return f"{ARTICLES[key][1]} [Kilde: Mobilvilkår {key}]"
    return ""

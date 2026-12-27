"""Amounts in whole NOK. Usage is ordered from oldest to newest."""
PLANS = {5: 249, 20: 349, 50: 499, 100: 699}
USAGE = [12, 16, 14]
INVOICES = [
    {"month": "September", "base": 699, "extra": 0},
    {"month": "Oktober", "base": 699, "extra": 0},
    {"month": "November", "base": 699, "extra": 129},
]


def recommend(current, usage=USAGE):
    peak = max(usage)
    plan = next((gb for gb in sorted(PLANS) if gb >= peak), None)
    if plan is None or PLANS[plan] >= PLANS[current]:
        return None
    return {"gb": plan, "price": PLANS[plan], "peak": peak,
            "annual": 12 * (PLANS[current] - PLANS[plan])}


def explain():
    bill = INVOICES[-1]
    return (f"Novemberfakturaen er på {bill['base'] + bill['extra']} kr. "
            f"Abonnementet kostet {bill['base']} kr. Et engangskjøp av en "
            f"utlandspakke på {bill['extra']} kr forklarer hele økningen fra oktober.")

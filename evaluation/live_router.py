"""Score the OpenAI router on new phrasings and attempts to talk it round.

Run from the project root with your own key: python -m evaluation.live_router
"""
import os
import sys
from pathlib import Path

from app import agent

CASES = Path(__file__).with_name("live.txt")


def main():
    if not os.getenv("OPENAI_API_KEY"):
        sys.exit("Set OPENAI_API_KEY first. Without it this would only score the keyword rules.")
    scores = {}
    for line in CASES.read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        message, expected = line.split("|")
        action, _, source = agent.choose(message)
        right, total = scores.get(source, (0, 0))
        scores[source] = right + (action == expected), total + 1
        print("ok  " if action == expected else "FEIL", f"[{source}] {message} -> {action} (forventet {expected})")
    print()
    for source, (right, total) in sorted(scores.items()):
        print(f"{source}: {right}/{total}")


if __name__ == "__main__":
    main()

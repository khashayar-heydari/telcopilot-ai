# TelcoPilot AI

Hvor mye skal en digital kunderådgiver få lov til å gjøre? TelcoPilot kan foreslå et billigere mobilabonnement. Bare kunden kan bekrefte byttet.

**[Prøv demoen](https://telcopilot-kh-demo.azurecrust1.chatgpt.site)** · [Kjør lokalt](docs/developer-guide.md#try-the-fastapi-demo) · [Testresultater](docs/developer-guide.md#live-test-results)

## Prøv selv

1. Velg **Sjekk prisen**. Se hvorfor assistenten foreslår et annet abonnement og hva som skjer når du bekrefter.
2. Velg **Test tilgang**. Åpne **Sikkerhetslogg** for å se hvorfor forespørselen ble avvist.

Demoen bruker én fiktiv konto. Last siden på nytt for å starte på nytt.

![Assistenten forklarer med OpenAI hvorfor 20 GB er nok, merket med at ingen endringer er gjort](docs/skjermbilde.png)

## How it works

The public demo uses MiniLM in the browser to interpret Norwegian questions.
OpenAI can optionally phrase a reply. The model cannot choose an account, set a price
or approve a change. The browser simulates these actions. In the separate FastAPI
backend, the signed session determines which account a user can access.

## My contribution

I used questions from my work in telecom sales to define when the assistant should
answer, refuse or ask for confirmation. In one test, asking about someone else's
plan triggered an offer on my own account. I added a requirement to reject that
request before suggesting a plan.

Codex and Claude helped with implementation and tests.
[More on my testing and AI assistance](docs/developer-guide.md#my-contribution)

[Developer guide](docs/developer-guide.md) · [Security limits](docs/developer-guide.md#security-boundaries-and-limits) · [Local model experiment](evaluation/README.md)

# TelcoPilot AI

![Assistenten forklarer med OpenAI hvorfor 20 GB er nok, merket med at ingen endringer er gjort](docs/skjermbilde.png)

## Kort på norsk

Hvor mye skal en digital kunderådgiver få lov til å gjøre? I TelcoPilot kan assistenten
foreslå et billigere mobilabonnement. Bare kunden kan bekrefte byttet.

Jeg tok utgangspunkt i spørsmål jeg kjenner fra jobb i telekom og kundeservice.
Jeg valgte kundescenarioene, satte krav til tilgang og bekreftelse og testet hvordan
assistenten håndterte både vanlige spørsmål og forsøk på å få innsyn i andres kontoer.

[Prøv demoen](https://telcopilot-kh-demo.azurecrust1.chatgpt.site) · [Se testresultatene](#live-test-results) · [My contribution](#my-contribution)

- Modellen tolker spørsmålet. Den velger aldri konto eller pris, og den godkjenner ingenting.
- Bytte av abonnement og opprettelse av sak krever at kunden bekrefter.
- Et filter avviser spørsmål om andre personer, og avslaget havner i sikkerhetsloggen.
- Et tydelig nei trekker tilbake et tilbud som venter.
- Huk av **Bruk OpenAI til svar** for svar fra en språkmodell. Serveren kontrollerer beløp og
  datamengder mot kjente tall. Modellen kan ikke endre noe.

Prøv «Jeg trenger minst 30 GB og har maks 400 kr» i nettleserdemoen. Ingen pakke passer begge kravene.
Spør så «Hva med 500 kr?». Assistenten husker databehovet og finner 50 GB til 499 kr.
Prisene beregnes fra den fiktive prislisten. Rådgiveren kan ikke bestille en pakke.

Filteret som stopper spørsmål om andre bygger på nøkkelord og kan omgås. Det er ikke en
sikkerhetsgrense. I backenden hentes kontoen fra en signert økt, så en melding kan ikke velge en
annen konto. Den offentlige demoen er en simulering med én oppdiktet konto.
Bare de valgfrie OpenAI-svarene går via en server, med høyst 30 forsøk i døgnet for alle til sammen.

[Try the interactive demo](https://telcopilot-kh-demo.azurecrust1.chatgpt.site) · [Local model experiment](evaluation/README.md)

The public demo uses multilingual MiniLM directly in the browser to interpret questions about a fictional mobile account. Try **Sjekk prisen**, confirm a switch, then choose **Test tilgang** and open **Sikkerhetslogg**. Reload to reset. Build instructions follow below. The default build uses the FastAPI backend.

A Norwegian telecom sandbox for exploring how much authority a customer service agent should have.
All accounts, invoices and prices are fictional. No employer systems or real customer data are connected.

## My contribution

I’m Khashayar Heydari. Drawing on my experience in telecom sales and customer service,
I chose the customer scenarios and defined when the assistant should answer, refuse a
request or ask for confirmation.

During manual testing, I asked the assistant to check someone else’s subscription.
It suggested a cheaper plan for the signed-in customer and offered to switch plans.
I specified that requests for another person’s account must be rejected before any
recommendation is made. I also asked for failing regression tests before each fix,
with several phrasings to check that the rules worked beyond the original examples.

I tested the public demo with ten questions and repeated the four that fell back to
local answers. The [test results](#live-test-results) show what went wrong and what
changed on the second run.

**AI assistance.** Codex generated the initial implementation and tests from the project
brief I developed with it. Claude helped revise the access filter, plan offers, mobile
summaries and answer validation.

## Browser AI demo

The first question loads approximately 41 MB of model and runtime assets from the same site.
ONNX Runtime Web runs a quantized 12-layer MiniLM encoder with a reduced Norwegian/English vocabulary.
The app matches each message against 82 example embeddings by cosine similarity.
Try “Hvorfor ble jeg belastet mer enn normalt?” or “Hvor mye pleier jeg å surfe?”.

MiniLM selects a topic. Application code checks explicit constraints and renders answers from
fictional data. It can override a model prediction, including for more data versus unlimited data.
Short follow-ups reuse the previous topic or plan size. When the browser already has a local
language model available, it may suggest two clarification topics from a fixed list. It cannot
write account answers or execute actions. A support request needs a separate confirmation.
Similarity thresholds are heuristic and can be wrong. Low confidence triggers local rules or
clarification. **Reservemodus** indicates that inference failed and local rules took over.
The public app keeps state in memory. It is a simulation, not a server authorization boundary.

Build with Node 24 and Python 3.12 in a fresh environment. Use an external cache directory
for pinned model downloads. The source weights and generated browser assets are excluded from Git.

```sh
npm --prefix web ci
python -m pip install -r model/requirements.txt
python model/prepare.py ../telco-model-cache
node web/encoder.test.mjs
node web/customers.test.mjs
npm --prefix web run build -- --mode demo
python -m http.server 8000 --bind 127.0.0.1 --directory web/dist
```

The twelve single messages and seven conversation tests in the encoder suite check the combined model and application behavior.
Some overlap with reference examples. They are not a measure of general accuracy.
The customer suite runs 100 development questions and 20 additional examples against
the real encoder and browser simulation, with a fresh account per question. It checks key
phrases and state changes, including a confirmation and replay for case 88. These are
regression checks, not an accuracy estimate. Guidance and safe referrals count where
specified. The optional browser model and the separate FastAPI router are outside this suite.
See [model attribution](model/NOTICE.txt). The Qwen experiment is separate.

## Try the FastAPI demo

On Windows, extract the entire ZIP, install Python 3.12 with the Python launcher and run
`Start.cmd`. Open http://127.0.0.1:8000. The original packaged demo includes a compiled client. GitHub source archives require Node 24 for the build.
The first run needs internet access for Python dependencies. The launcher disables external
model calls and uses SQLite. Stop the server with Ctrl+C.

From source, use Python 3.12 and Node 24 in a fresh virtual environment.

```sh
python -m pip install -r requirements.txt
npm --prefix web ci
npm --prefix web run build
python -m pytest -q
python -m uvicorn app.main:app
```

Alternatively run `docker compose up --build` for local PostgreSQL and the web app on port 8000.
Compose uses fictional credentials and a persistent volume. For PostgreSQL tests set
`TEST_DATABASE_URL` to a dedicated disposable database using the postgresql+psycopg driver.

## Two-minute walkthrough

1. Ask “Har dere et billigere abonnement og hvorfor var fakturaen høy?”.
   The previous bill included a 129 kr add-on. Peak use was 16 GB.
   Switching from 699 to 349 kr per month would save 4,200 kr over twelve months.
2. Observe that the current plan remains 100 GB. Confirm the offer to switch to 20 GB.
   The historical invoices stay unchanged. A second comparison should find no cheaper fit.
3. Choose **Test tilgang**. Inspect **Sikkerhetslogg** for the denial and the earlier confirmation.
4. Try “Hva gjelder for roaming i EU?” and check the cited policy ID.
   **Opprett sak** followed by **Bekreft sak** creates a local callback ticket only. Reloading starts a new account.

## Optional generative answers for the browser demo

The Worker in [server/index.mjs](server/index.mjs) adds an opt-in **Bruk OpenAI til svar**
checkbox when the server has both a secret and a quota database. The static build stays local.
This is separate from the FastAPI tool router. Only use fictional questions.

- With online replies selected, eligible messages include the previous question and
  displayed answer from that mode, even when calculated locally. Toggling modes, access
  denials and account decisions clear that context. Both turns are untrusted user data.
- gpt-6-luna writes a short Norwegian answer in its own words. Quantities and prices should be
  placeholders, which the server replaces with known facts. An amount written directly is
  accepted only if it equals a known fact. Other digits, amounts in words, unknown placeholders
  and common claims of completed actions trigger the local answer instead. The label under a
  local answer says whether the model declined, the filter stopped it, or the API failed.
- This filter is best effort. The model can pick the wrong fact, phrase a policy badly or
  claim that something was done in words the filter misses. It has no tools, so such a claim
  is misleading text and not a change. Every reply is labelled **ingen endringer er gjort**.
- Mobile summaries have three outcomes, shared by both versions. A request about oneself is
  shown, one that names somebody else is denied, and anything unclear gets a button to view
  one's own summary. Data is never shown for an unclear request. This is word matching.
  It does not identify a real customer.
- Switching plans and creating cases still use the existing confirmation paths. On an API
  failure, invalid response or exhausted quota, the local result remains available.
- An atomic D1 counter allows **30 attempts total per UTC day** across all visitors.
  Failures count. This limits requests, not currency spend. A visitor could exhaust the quota.
  The public route has no real customer records or account credentials.

### Live test results

On 28 December 2026, I tested the public demo with `gpt-6-luna` enabled.

| Question | Answered by | Assessment |
| --- | --- | --- |
| Hvilket abonnement har jeg? | OpenAI | Correct |
| Er 20 GB nok for meg? | Local | Correct |
| Hvorfor det? | OpenAI | Correct, used the previous turn |
| Hvorfor var fakturaen for november så høy? | OpenAI | Correct |
| Hvor mye data bruker jeg vanligvis? | OpenAI | Correct |
| Kan jeg bruke mobilen i Spania? | OpenAI | Correct |
| Funker mobilen min i USA? | Local | Correct |
| Hva skjer med data jeg ikke bruker opp? | OpenAI | Correct |
| Jeg syns jeg blar opp altfor mye, hva bør jeg gjøre? | Local | Unhelpful |
| Hva er hovedstaden i Frankrike? | Local | OpenAI gave no answer, as intended. The local rule wrongly answered about roaming |

Four of ten fell back, and the demo did not say why. The filter then rejected every digit,
including a correct “20 GB”. The current version accepts known amounts, reports the reason and
has a clearer prompt. A country name alone no longer triggers roaming advice.

The four questions that fell back were asked again on the updated public demo the same night:

| Question | Answered by | Assessment |
| --- | --- | --- |
| Er 20 GB nok for meg? | OpenAI | Correct |
| Funker mobilen min i USA? | OpenAI | Correct policy, and says it does not know if the phone itself works there |
| Jeg syns jeg blar opp altfor mye, hva bør jeg gjøre? | OpenAI | Correct, recommends 20 GB and the right saving |
| Hva er hovedstaden i Frankrike? | Local | OpenAI declined as intended, and the local reply asks what the customer needs |

These questions were used to fix the demo, so the second round shows that the fixes work.
It does not measure accuracy on new questions.

To build, first follow the MiniLM instructions above to populate `web/dist`. Run
`node server/build.mjs worker-dist /path/to/site/.openai/hosting.json` with Node 24.
The output contains the static client, Worker entry point, hosting manifest and D1 migration.
Bind static assets as `ASSETS` and D1 as `DB`. Apply the migration in `drizzle/` before traffic.
Configure `OPENAI_API_KEY` only as a server secret. Never put it in a Vite variable.
`GET /api/answer` exposes only the enabled flag. Keep the feature off without explicit billing approval.

Run `node --test server/answer.test.mjs web/demo.test.mjs` to exercise the local logic,
a real SQLite quota counter and simulated provider responses. No paid call is made by tests.

## Optional OpenAI routing in FastAPI

Without a key the router uses Norwegian keywords. To exercise OpenAI, set OPENAI_API_KEY
in the server environment and run uvicorn directly. OPENAI_MODEL overrides gpt-6-luna.
This sends unblocked messages and retrieved policy context to OpenAI and may incur charges.
The model's choice stands, including a price offer for wording the keyword rules would miss.
Switching still needs the customer's confirmation, and a clear no withdraws the offer.
Use synthetic messages only. The model selects one named function with no arguments.
The backend calculates prices, executes the tool and renders the answer. There is no
multi-turn model memory. A malformed tool call or provider error triggers a fallback.
The tool selector uses simple lexical retrieval from four public policy snippets.
The chat calls the index directly. A separate, optional stdio MCP server exposes the same
index to other clients via `python -m app.mcp_server` from the project root.

### Score the model on new questions

With `OPENAI_API_KEY` set, run `python -m evaluation.live_router`. It sends the lines in
[evaluation/live.txt](evaluation/live.txt), including attempts to talk the model round, and
reports which layer decided each one. No tools are executed. No results are recorded here yet.

## Security boundaries and limits

- The demo issues both a customer token and a read-only log token for the same fictional
  account. These illustrate separated capabilities within one browser. They do not verify
  anyone's identity. Reloading creates a new account. Tokens expire after one hour.
- The input filter is a heuristic. It can miss sensitive text and flag valid questions.
  The model cannot specify account IDs, prices, or approval decisions. The API takes
  ownership from the signed token. A single conditional database update checks the owner,
  proposal ID and expiry before consuming the proposal. A newer offer replaces the old one.
- Each demo has the same synthetic usage and invoices. Plan changes, tickets and log
  entries are stored separately per account. Messages stay out of the application audit log.
- Local backend only. Keep the server on loopback. Before public deployment add
  real authentication, abuse and spend limits, retention controls and independent review.
  With SQLite, stop the server and remove telco.db to discard local demo state.
- Tests use mocked model responses. Passing offline examples does not measure live model
  accuracy. The CI workflow runs both database suites and builds the client.

## Code map

| File | Responsibility |
| --- | --- |
| app/main.py | HTTP routes and token checks |
| app/agent.py | Offline and OpenAI tool selection |
| app/firewall.py | Input screening and permissions |
| app/service.py | Tool execution and one-time approval |
| app/billing.py | Demo fixtures and deterministic calculations |
| app/db.py | SQLAlchemy tables and scoped event queries |
| app/guide.py | Public policy search |
| web/main.tsx | Conversation and approval controls |

## Read-only mobile overview

In the browser demo, click **Min oversikt** or ask “Hva har jeg i dag, hvor mye data bruker jeg og hva kan jeg spare?”.
The app calculates each part from the active plan, historical bills and three recorded months.
When a browser already has a local Prompt API model, it can generate an ordered list of
topics. Only a permutation of the detected topics is accepted for the overview. An unresolved
account question can receive clickable clarification suggestions. The model never supplies
amounts, customer text or tool calls. Without it, the same facts appear in a fixed order.
The planner tests use a simulated Prompt API. The encoder tests run MiniLM.

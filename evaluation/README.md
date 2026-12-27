# Routing experiment

Can a small local model distinguish a bill explanation from a price comparison?
This CPU experiment reads the action vocabulary from app/firewall.py and constrains
the output to a single action. It never executes a tool or sends customer data.

On ten synthetic development examples (six Norwegian and four English), the
example-based prompt selected the intended action eight times. It chose review
instead of invoice for a simple bill question, and compare instead of review for
a combined request. Both errors would lead to an unnecessary or incomplete answer.
See [the recorded outputs](results.jsonl). The prompt was refined on these same
cases, so this is a smoke test, not a held-out accuracy estimate.

The first instruction-only run missed all ten. Both prompt format and whitespace
handling changed during development. The optional --baseline flag uses the earlier
instructions with the current grammar. Results can vary by runtime.

## Reproduce

Use Node 24 and the project's Python environment. Download
[Qwen3-0.6B-Q8_0.gguf](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF)
outside the checkout. From the repository root run

```sh
npm install --prefix evaluation --no-save --no-package-lock node-llama-cpp@3.22.5
node evaluation/router.mjs /path/to/Qwen3-0.6B-Q8_0.gguf
```

The local model is separate from the browser simulation and the OpenAI API adapter.
Authorization must remain independent of the predicted action.

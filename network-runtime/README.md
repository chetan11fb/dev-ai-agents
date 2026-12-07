# DEV-AI Agent Network Runtime

A dependency-free Node.js 18+ companion runtime for the DEV-AI catalog.

## What it provides

- Public discovery at `/.well-known/agent-network.json` and `/api/agents`.
- A browser UI at `/` or `/network` for selecting and invoking catalog agents.
- A real invocation endpoint: `POST /api/agents/:id/invoke`.
- Model-backed execution using an OpenAI-compatible Chat Completions endpoint. It loads the selected agent's actual Markdown prompt from this repository; it never returns fabricated/demo completions.
- Request size limits, input validation, prompt-path containment, timeout and explicit 503 when provider credentials are not configured.

## Run locally

From the repository root:

```bash
node scripts/build-agent-network.mjs
OPENAI_API_KEY=... OPENAI_MODEL=... node network-runtime/server.mjs
```

Optional environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4173` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible API base |
| `OPENAI_API_KEY` | unset | Server-side provider key; never expose to browser |
| `OPENAI_MODEL` | unset | Model name |
| `AGENT_TIMEOUT_MS` | `60000` | Per-invocation timeout (max 120s) |
| `PUBLIC_AGENT_BASE_URL` | request origin | Public base URL used in discovery URLs |

## API

`GET /.well-known/agent-network.json` — public network manifest.

`GET /api/agents` — agent catalog with absolute invocation endpoints.

`POST /api/agents/:id/invoke`

```json
{ "input": "Review this API design", "context": "ASP.NET Core 8; REST; SQL Server" }
```

Success response:

```json
{ "agentId": "dev-ai-dotnet", "status": "completed", "output": "...", "model": "...", "durationMs": 1234 }
```

The request and response JSON Schemas are in `network/schemas/`.

## Deployment and security

Deploy this runtime behind HTTPS and an authentication/rate-limiting gateway before exposing invocation publicly. Configure provider credentials only as server-side secrets. The sample runtime is intentionally unauthenticated for local evaluation and MUST NOT be exposed to the public internet without an auth layer, quotas, abuse protection, CORS policy and observability. Agent output is untrusted and requires human review.

## Interoperability status

The manifest and HTTP contract are DEV-AI's versioned network adapter. They expose discoverable agent metadata and structured invocation, but do not claim certification against an external Open Agentic Web/A2A schema. If the challenge publishes a mandatory schema or transport profile, map this adapter to that exact version before submission.

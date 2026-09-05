<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — BuyBound

Coding agents working in this repo must follow this file.

## Project

**Product:** BuyBound  
**Track:** [Razorpay AI Buildathon](https://razorpay.com/buildathon/) — **Track 01: AI Growth & Agentic Commerce**  
**Pitch:** Don't just make merchants visible to AI buyers — help them **win the purchase**. Agents propose. Policy binds.

**Core loop:** Simulate → Diagnose → Optimize → Transact → Measure → Learn

### Track bar (non-negotiable)

1. Real Razorpay **test-mode** money flow (or demo-mode with identical gates when keys are absent)
2. Every money action is **explainable, bounded, gated**
3. Full **audit trail** for financial decisions
4. At least one **graceful failure** path (payment timeout → policy retry → success/abort)

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- File-backed merchant state: `data/merchant-state.json`
- Razorpay Node SDK (`src/lib/razorpay.ts`)
- UI routes: `/` · `/demo` · `/dashboard` · `/architecture`

## Repo map

```text
src/lib/           # domain engines (simulator, policy, checkout, agents)
src/lib/agents/    # growth agents (pricing/offer/upsell orchestration)
src/app/api/       # HTTP API surface
src/app/*/page.tsx # UI pages
src/components/    # shared UI
docs/              # PS, architecture, demo script, checklists
scripts/           # smoke tests (demo-api.mjs)
data/              # catalog, interactions, userset/, runtime state
ml/                # FastAPI + train/ingest
models/            # trained artifacts (weights gitignored)
artifacts/         # validation evidence
```

| Concern | Path |
| --- | --- |
| Knowledge graph helpers | `src/lib/knowledge-graph.ts` |
| Catalog loader | `src/lib/catalog.ts` / `data/catalog.json` |
| ML client | `src/lib/ml/client.ts` + `ml/server.py` |
| Types | `src/lib/types.ts` |
| Seed catalog + intents | `src/lib/seed.ts` |
| Persist / reset state | `src/lib/store.ts` |
| AI buyer simulator | `src/lib/simulator.ts` |
| Loss diagnoser | `src/lib/diagnoser.ts` |
| Growth agents | `src/lib/agents/growth.ts` |
| Policy engine | `src/lib/policy-engine.ts` |
| Checkout + retry | `src/lib/checkout.ts` |
| Razorpay | `src/lib/razorpay.ts` |
| Demo pipeline | `src/lib/demo-pipeline.ts` |
| Audit ledger | `src/lib/audit.ts` |
| KPIs | `src/lib/metrics.ts` |

Docs: `docs/PROBLEM_STATEMENT.md` · `docs/ARCHITECTURE.md` · `docs/DEMO_SCRIPT.md` · `docs/FINAL_READINESS_CHECKLIST.md`

## Hard architecture rules

1. **LLMs/heuristics/pretrained models propose; policy engine decides.** Never let model output be the final gate on discounts, orders, retries, or spend.
2. **Phase 1 ML:** pretrained embeddings via `ml/server.py` (`MODEL_ID`, default MiniLM; optional BLaIR). Catalog from `data/catalog.json`.
3. **Phase 2:** user datasets → train conversion head; do not remove Phase-1 retrieval.
4. **Keep three growth agents** (pricing / offer / upsell) + catalog fixes — do not spawn agent sprawl.
5. **Every money path must write audit events** via `appendAudit`.
6. **Demo mode must mirror live test mode** when Razorpay keys are missing.

## ML commands

```bash
.\.venv\Scripts\activate
pip install -r ml/requirements.txt
npm run ml:setup
npm run ml:serve   # :8001
npm run dev        # :3000
```

## Coding conventions

- TypeScript strict; shared types live in `src/lib/types.ts`
- Server domain logic in `src/lib/*`; thin `src/app/api/**/route.ts` handlers
- Client UI: `"use client"` only where needed; fetch APIs, don't duplicate engines in the browser
- Money formatting: `src/lib/format.ts` (`formatInr`) for client; avoid importing Node-only modules into client components
- Classnames: `cn()` from `src/lib/utils.ts`
- State mutations go through `updateState` / `saveState` — don't write `data/` ad hoc from random files
- After changing engines, keep `/demo` six-scene flow working (before → diagnose → policy gate → checkout → failure retry → after)

## UI guidance

- Dashboard/demo product: clear metrics over decoration
- Avoid generic purple-gradient / cream-serif AI aesthetics
- Brand direction: deep navy + blue accent + growth teal (see `src/app/globals.css`)
- Fonts: Outfit (UI) + Fraunces (display) — already wired in `layout.tsx`

## Commands

```bash
npm install
npm run dev          # http://localhost:3000
npm run build
npm run demo:api     # needs dev server; smoke-tests pipeline + checkout retry
```

Env: copy `.env.example` → `.env.local` for Razorpay test keys (optional).

## What not to do

- Do not remove the policy gate or audit requirements to “simplify” demos
- Do not commit secrets (`.env*`); `.env.example` is fine
- Do not commit `data/merchant-state.json` (runtime artifact)
- Do not add offense-capable fraud tooling (Track 02 territory; this is growth/commerce)
- Do not expand scope into unrelated tracks unless asked

## Demo contract (judges)

`/demo` must still show:

1. Before simulation metrics  
2. Loss diagnosis headline  
3. **₹700 BLOCKED → ₹350 APPROVED** policy moment  
4. Razorpay order create  
5. Forced payment failure → retry success  
6. Before/after win-rate and revenue uplift  

Narration notes: `docs/DEMO_SCRIPT.md`

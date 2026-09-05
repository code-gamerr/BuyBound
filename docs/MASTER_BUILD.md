# Master Build Alignment

This repo implements the [Master Build Prompt](./MASTER_BUILD_PROMPT.md) on **Next.js + file-backed state** (adapted from FastAPI/PostgreSQL — behavioral rules are identical).

## Pitch (what judges grade)

> **Governance kernel** — policy + consent + audit — is the product. Growth agents are demo clients.

Revenue uplift is the headline narrative; **explainable, bounded, gated money actions** are what's graded.

## Tier status

| Tier | Scope | Status | Key paths |
| --- | --- | --- | --- |
| **0** | Governance + commerce core | **Done** | `mandates.ts`, `policy-engine.ts`, `checkout.ts`, `audit.ts`, `failure-classifier.ts` |
| **1** | Agent-readable surfaces | **Done** | `/agent/catalog.json`, `simulator.ts`, `diagnoser.ts` |
| **2** | Growth agents + experiment | **Done** | `agents/growth.ts`, `elasticity.ts`, `demo-pipeline.ts` |
| **3** | Dashboard + demo polish | **Done** | `/demo`, `/dashboard`, `growth-report.ts` |

## Governance kernel (Tier 0)

```text
Agent proposes action
        ↓
   createMandate()  →  policy evaluate  →  ALLOW | BLOCK | NEEDS_APPROVAL
        ↓
   audit event (always, including BLOCK)
        ↓
   requires_confirmation?  →  POST /api/mandates/{id}/approve
        ↓
   checkout / Razorpay (idempotency_key = mandate_id)
        ↓
   webhook = source of truth for payment status
        ↓
   hash-chained audit ledger
```

### APIs

| Endpoint | Purpose |
| --- | --- |
| `POST /api/mandates` | Create mandate from proposed action |
| `POST /api/mandates/{id}/approve` | User consent |
| `POST /api/mandates/{id}/reject` | User rejection |
| `GET /api/audit?verify=true` | Audit trail + chain verification |
| `POST /api/webhooks/razorpay` | Payment status (webhook = truth) |
| `GET /agent/catalog.json` | Read-only agent catalog (simulator consumes this) |

### Scripts

```bash
npm run verify:audit    # Walk hash chain in data/merchant-state.json
npm run demo:api        # Tier 0 smoke: policy block, failure, retry
```

## Acceptance checklist

- [x] End-to-end happy-path transaction (Razorpay test or demo mode)
- [x] Induced failure + policy-controlled retry (`force_fail` + `/api/checkout/retry`)
- [x] Policy blocks out-of-bounds action live (₹700 → BLOCK, ₹350 → ALLOW)
- [x] Full audit trail for happy + failure paths
- [x] Audit hash chain verifiable (`npm run verify:audit`, `GET /api/audit?verify=true`)
- [x] Catalog feed consumed by simulator (`getAgentCatalogProducts`)
- [x] Before/after experiment with labeled simulation estimates
- [x] No Razorpay/discount without policy + mandate path

## Explicit non-goals (honored)

- No full ACP/UCP checkout OAuth / payment token exchange (optional UCP façade exists; not graded path)
- No graph DB — relational-style queries via `knowledge-graph.ts`
- No closed-loop ML retraining in demo
- Heuristic/elasticity labeled as rule-based in `elasticity.ts` and simulator comments
- ML conversion head optional — simulator works deterministically without ML service

## Numbers discipline

- Revenue figures: labeled **simulated estimate** in `growth-report.ts` and `/demo`
- Offer agent: `conversion(d) = base + max_lift × d / saturation` in `elasticity.ts`
- AI Commerce Score: measurable ratios in `commerce-score.ts`

## OSS composition

See [OSS_STACK.md](./OSS_STACK.md) — compose UCP vocabulary + Sentence Transformers; own the governance kernel.

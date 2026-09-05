# Architecture

## System overview

```text
AI BUYER
   │
   ▼
Intent Interpreter → AI Buyer Simulator → Merchant Knowledge Graph
                                         (catalog, inventory, delivery, policies)
   │
   ▼
Ranking / Reasoning → Revenue Optimizer (Pricing · Offer · Upsell)
   │
   ▼
Policy Engine (deterministic) → APPROVED | BLOCKED | NEEDS_APPROVAL
   │
   ▼
Razorpay Orders API → Payment → Failure Agent → Order Service
   │
   ▼
Audit Ledger → Growth Analytics → Learning loop
```

## Key design rule

| Layer | Role |
| --- | --- |
| LLM / heuristic agents | **Propose** actions & diagnoses |
| Policy engine | **Decide** if money actions are allowed |
| Razorpay | **Settle** payments (test mode) |
| Audit ledger | **Record** every gated decision |

Never let the LLM be the final gate on money.

## Modules (code map)

| Module | Path |
| --- | --- |
| Knowledge graph | `src/lib/knowledge-graph.ts` |
| Types | `src/lib/types.ts` |
| Seed merchant + intents | `src/lib/seed.ts` |
| File-backed state | `src/lib/store.ts` |
| Simulator | `src/lib/simulator.ts` |
| Diagnoser | `src/lib/diagnoser.ts` |
| Growth agents | `src/lib/agents/growth.ts` |
| Policy engine | `src/lib/policy-engine.ts` |
| Checkout + failure | `src/lib/checkout.ts` |
| Razorpay client | `src/lib/razorpay.ts` |
| Demo pipeline | `src/lib/demo-pipeline.ts` |
| Audit | `src/lib/audit.ts` |
| Commerce score | `src/lib/commerce-score.ts` |
| UCP subset façade | `src/lib/ucp/*`, `/api/ucp/*` |
| Agent tools | `src/lib/agent-tools.ts` |

## API surface

| Method | Route | Purpose |
| --- | --- | --- |
| GET/DELETE | `/api/merchant` | Load / reset merchant state |
| POST | `/api/simulate` | Run N AI buyer intents |
| GET | `/api/diagnose` | Loss diagnosis from last sim |
| POST | `/api/optimize` | Run growth agents + policy demo |
| POST | `/api/demo/run` | Full before→optimize→after |
| POST | `/api/intent/evaluate` | Single intent evaluation |
| POST | `/api/checkout/create-order` | Policy check + Razorpay order |
| POST | `/api/checkout/pay` | Capture (supports force fail) |
| POST | `/api/checkout/retry` | Policy-controlled retry |
| GET/POST | `/api/policy` | Read policy / evaluate a proposed money action |
| GET | `/api/audit` | Audit ledger |
| GET | `/api/metrics` | KPI snapshot |

## Merchant policy (example)

```json
{
  "max_discount": 500,
  "max_order_value": 15000,
  "max_campaign_budget": 10000,
  "requires_user_confirmation": true,
  "approval_required_above": 300,
  "max_payment_retries": 2,
  "allowed_actions": [
    "offer_discount",
    "add_bundle",
    "fix_attributes",
    "prefer_variant",
    "retry_payment"
  ]
}
```

## ML stack (Phase 1 + 2)

| Piece | Path |
| --- | --- |
| BLaIR embedder | `ml/embedder.py` (default `hyp1231/blair-roberta-base`) |
| Catalog load/generate | `ml/generate_catalog.py`, `ml/load_catalog.py` |
| Rank + predict API | `ml/server.py` (`/rank`, `/predict`, `/reload`) |
| Ingest interactions | `ml/ingest_user_dataset.py` |
| Train reactivation | `ml/train_reactivation.py` → `models/reactivation_model.joblib` + `models/reactivation_metrics.json` |
| Legacy conversion compatibility | `ml/train_conversion.py` → `models/conversion_model.joblib` + `models/metrics.json` |
| Next.js ML client | `src/lib/ml/client.ts` |

Retrieval (BLaIR) proposes product matches; conversion head scores `P(purchase)`; **policy engine still gates money**.

## Open-source composition

See [OSS_STACK.md](./OSS_STACK.md) for the full map. Summary:

| Composed | Proprietary |
| --- | --- |
| UCP subset façade (`/api/ucp/*`) | AI buyer simulator, diagnoser, growth agents |
| Sentence Transformers (ML service) | Policy engine, audit ledger |
| Conversion head (`LogisticRegression(max_iter=1000)`) | Razorpay adapter, experiment engine |

**Not in v1:** pgvector, Feast, Medusa, full UCP/ACP spec compliance.

## UCP subset API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/ucp/discovery` | Capabilities + endpoint map |
| GET | `/api/ucp/products` | Agent-readable product feed |
| GET | `/api/ucp/products/{id}` | Product detail |
| POST/GET | `/api/ucp/cart` | Create cart / add line / fetch |
| POST | `/api/ucp/checkout` | Policy-gated checkout session |
| GET | `/api/ucp/orders/{id}` | Order status |

Agent tools (MCP-style wrappers): `src/lib/agent-tools.ts`

The UCP cart façade is process-local for this demo; orders, mandates, and the
audit ledger are file-backed. Persist carts before deploying across processes.


# Open-Source Composition Strategy

**Principle:** Build the proprietary growth loop yourself; compose established OSS for protocol, retrieval, and ML primitives.

> Do not fork Medusa, Saleor, or a community “AI ecommerce agent.”  
> Do not implement the full UCP/ACP spec for the hackathon — implement the **subset you need**.

## North star (Phase 0)

**Single measurable outcome:** increase the percentage of simulated AI buyer intents that become successful Razorpay transactions.

```text
1,000 AI buyer intents → baseline win rate → optimize → same intents → after win rate
```

Demo target (from `/demo` experiment):

```text
Before win rate     ~41%
After win rate      ~64%
Incremental revenue ₹X
Audited money actions 100%
```

---

## What we own (proprietary core)

These modules are **not** outsourced to OSS repos:

| Capability | Path |
| --- | --- |
| AI buyer simulator | `src/lib/simulator.ts` |
| Lost-opportunity diagnoser | `src/lib/diagnoser.ts` |
| Revenue / growth report | `src/lib/growth-report.ts` |
| Growth agents (offer / upsell / catalog) | `src/lib/agents/growth.ts` |
| Policy & governance kernel | `src/lib/policy-engine.ts` |
| Razorpay adapter + retry | `src/lib/checkout.ts`, `src/lib/razorpay.ts` |
| Audit ledger | `src/lib/audit.ts` |
| Experiment engine (before/after) | `src/lib/demo-pipeline.ts` |
| Merchant knowledge graph | `src/lib/knowledge-graph.ts` |
| Measurable AI Commerce Score | `src/lib/commerce-score.ts` |

---

## What we compose (OSS primitives)

| Layer | OSS choice | How we use it | Repo path |
| --- | --- | --- | --- |
| Commerce protocol | **UCP** (primary) | UCP-inspired subset: discovery, product feed, cart, checkout, order status | `src/lib/ucp/*`, `/api/ucp/*` |
| Compatibility reference | **ACP** | Vocabulary only (buyer/agent/business/capabilities) — no dual protocol | docs + UCP mappers |
| Protocol reference | **UCP Samples** | Architecture pattern (discovery → checkout → payment → order), not blind fork | `docs/OSS_STACK.md` |
| Semantic retrieval | **Sentence Transformers** | BLaIR / MiniLM embedder in ML service | `ml/embedder.py`, `ml/server.py` |
| Conversion ranking | **LightGBM-style head** | Trained `P(purchase)` on merchant interactions | `ml/conversion.py`, `ml/train_conversion.py` |
| Research playground | **RecBole / LightFM** | Optional offline experiments — not production serving | future `ml/experiments/` |
| Experiment tracking | **MLflow** | Optional — metrics already in `models/metrics.json` | not wired in v1 |
| Feature store | **Feast** | **Not in v1** — adds infra without demo lift | — |
| Vector DB | **pgvector** | **Not in v1** — file-backed embeddings (`catalog_embeddings.npz`) | `models/` |
| Agent tool pattern | **commercetools Commerce MCP** | Thin tool wrappers over domain APIs | `src/lib/agent-tools.ts` |
| Governance inspiration | **ACK / AP2** | Identity, bounded authority, audit — implemented in policy + audit | `policy-engine.ts`, `audit.ts` |
| AI-readiness scoring | **agentic-commerce-spec** | Input to catalog completeness signals — we go further with revenue loop | `commerce-score.ts` |

### Explicitly not using as foundation

- **Medusa** — commerce platform, not growth agent
- **Full PostgreSQL + Redis rewrite** — file-backed store until post-hackathon
- **Pinecone / separate vector DB** — embeddings colocated with catalog artifacts
- **Community agentic-commerce wrappers** with tiny communities — prefer official UCP/ACP + established ML

---

## Runtime architecture

```text
                    MERCHANT DASHBOARD (/dashboard, /demo)
                              │
                              ▼
                    AI GROWTH AGENT ORCHESTRATOR
                    (demo-pipeline + growth agents)
                              │
          ┌───────────────────┼────────────────────┐
          ▼                   ▼                    ▼
   AI Buyer Simulator   Opportunity Engine    Growth Agents
          │                   │                    │
          │            commerce-score.ts      policy-engine.ts
          ▼
   ml/server.py (Sentence Transformers + conversion head)
          │
          ▼
   Merchant Knowledge Graph (catalog, inventory, delivery, policy)
          │
          ▼
   UCP Subset Layer (/api/ucp/*)  ← protocol façade, not full spec
          │
          ▼
   Policy Engine → ALLOW | BLOCK
          │
          ▼
   Razorpay test mode → Failure recovery → Audit ledger
          │
          ▼
   Experiment engine (before/after) → Growth report
```

---

## UCP subset (hackathon scope)

Inspired by [UCP Samples](https://github.com/Universal-Commerce-Protocol/samples) layout:

| Capability | Route | Backed by |
| --- | --- | --- |
| Discovery | `GET /api/ucp/discovery` | Merchant policy + capabilities |
| Product feed | `GET /api/ucp/products` | `knowledge-graph.ts` |
| Product detail | `GET /api/ucp/products/[id]` | `getProduct()` |
| Cart | `POST /api/ucp/cart`, `POST /api/ucp/cart/items` | In-memory cart store |
| Checkout | `POST /api/ucp/checkout` | `checkout.ts` + policy |
| Order status | `GET /api/ucp/orders/[id]` | `MerchantState.orders` |

Payment capability delegates to existing `/api/checkout/*` + Razorpay adapter after policy gate.

---

## ML path (current + optional)

**Now (production demo path):**

```text
catalog.json → embedder (BLaIR/MiniLM) → catalog_embeddings.npz
interactions → train_conversion.py → conversion_model.joblib
FastAPI /rank + /predict → simulator + growth agents
```

**Later (research, not blocking demo):**

```text
RecBole / LightFM offline benchmarks → pick winner → export weights → /reload
MLflow for experiment lineage
pgvector if we migrate merchant state to Postgres
```

---

## Coding-agent skills (optional dev tooling)

For Cursor / Claude Code protocol work, consider installing skills from  
[OrcaQubits/agentic-commerce-skills-plugins](https://github.com/OrcaQubits/agentic-commerce-skills-plugins):

- `ucp-agentic-commerce` — UCP checkout/payment patterns
- `acp-agentic-commerce` — ACP compatibility reference
- `ap2-agentic-payments` — payment mandates / governance vocabulary

These guide **implementation**; they do not replace the proprietary growth loop.

---

## Phase map (your roadmap → this repo)

| Phase | Status | Module |
| --- | --- | --- |
| 0 Freeze MVP | Done | `docs/OSS_STACK.md`, `/demo` metrics |
| 1 Merchant foundation | Done (file store) | `types.ts`, `seed.ts`, `store.ts` |
| 2 AI buyer simulator | Done | `simulator.ts` |
| 3 AI Commerce Score | **Hardened** | `commerce-score.ts` |
| 4 Lost opportunity | Done | `diagnoser.ts` |
| 5 Revenue impact | Done | `diagnoser.ts`, `growth-report.ts` |
| 6 Growth agents | Done | `agents/growth.ts` |
| 7 Policy engine | Done | `policy-engine.ts` |
| 8 Razorpay layer | Done | `checkout.ts`, `razorpay.ts` |
| 9 Failure recovery | Done | `checkout.ts` retry path |
| 10 Audit ledger | Done | `audit.ts` |
| 11 Experiment engine | Done | `demo-pipeline.ts` |
| 12 Command center | Done | `/dashboard` |
| 13 Demo mode | Done | `/demo`, `POST /api/demo/run` |
| **UCP façade** | **New** | `src/lib/ucp/*`, `/api/ucp/*` |

---

## Decision log

1. **Keep Next.js + file store** for hackathon velocity (AGENTS.md).
2. **UCP as primary protocol façade**; ACP as reference vocabulary only.
3. **Sentence Transformers via existing ML service** — no pgvector until Postgres migration.
4. **Policy engine remains deterministic** — ML proposes, policy decides.
5. **No Feast / Medusa / full spec compliance** in v1.

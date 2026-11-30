# BuyBound

**Razorpay AI Buildathon — Track 01: AI Growth & Agentic Commerce**

> BuyBound doesn't just make merchants visible to AI buyers—it helps them win the purchase. Agents propose. Policy binds.

## Quick start

```bash
npm install
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r ml/requirements.txt

# Phase 1 — BLaIR retrieval
# Optional: export MODEL_ID="hyp1231/blair-roberta-base"
npm run ml:setup          # catalog + embeddings
npm run ml:train:reactivation # UCI Online Retail II real-data model
npm run ml:serve          # terminal 1 — :8001
npm run dev               # terminal 2 — :3000
```

Open:

- http://localhost:3000 — pitch landing
- http://localhost:3000/demo — six-scene hackathon demo
- http://localhost:3000/dashboard — merchant console + ML status (BLaIR + AUC)
- http://localhost:3000/architecture — system map

Read [FINAL_READINESS_CHECKLIST.md](docs/FINAL_READINESS_CHECKLIST.md) before
demo day for the complete runtime verification and honest readiness status.

### Real-data reactivation model

The reactivation model trains on UCI Online Retail II (downloaded automatically
without an API key). It excludes guests, cancelled invoices, non-product
charges, returns, and invalid monetary rows; builds customer RFM features at a
temporal cutoff; and saves `models/reactivation_model.joblib` plus
`models/reactivation_metrics.json`.

```bash
npm run ml:train:reactivation
```

The model predicts repeat purchase within 90 days. Its fixed GBP→INR
conversion rate, cleaning counts, temporal leakage checks, class distribution,
calibration, and train/test metrics are recorded in the metrics file.

### Bring your own eligible interaction data

```bash
# drop CSVs into data/datasets/ (*interaction* / *session*)
# or use the bundled userset: data/userset/Ecommerce.csv via npm run ml:ingest:userset
npm run ml:ingest
npm run ml:train
curl -X POST http://127.0.0.1:8001/reload
```

### Razorpay test mode (optional)

Copy `.env.example` → `.env.local` and add test keys. Set
`PAYMENT_MODE=razorpay_test` for an explicit test-mode adapter. Set
`PAYMENT_MODE=demo` for the deterministic rehearsal; without keys, checkout
uses demo order/payment IDs with the same policy + audit + retry flow.

```env
RAZORPAY_KEY_ID=rzp_test_xxx
RAZORPAY_KEY_SECRET=xxx
PAYMENT_MODE=razorpay_test
ML_SERVICE_URL=http://127.0.0.1:8001
MODEL_ID=hyp1231/blair-roberta-base
```

## What this builds

| Capability | What it does |
| --- | --- |
| BLaIR retrieval (Phase 1) | Pretrained e-com embeddings match AI buyer intents to catalog |
| Reactivation model | Real-data `P(repeat purchase)` with temporal holdout metrics in `models/reactivation_metrics.json` |
| Catalog | `data/catalog.json` (180 SKUs) or CSV via `ml/load_catalog.py` |
| Diagnoser | Loss reasons (delivery, price, attributes, …) |
| Growth agents | Catalog fix, real-data retention offer, upsell |
| Policy engine | Deterministic money gates |
| Razorpay checkout | Order → pay → forced failure → policy retry |
| Hot-swap | `POST /reload` loads new embeddings/conversion without UX change |

## Core loop

**Simulate → Diagnose → Optimize → Transact → Measure → Learn**

## Docs

- [Problem statement](docs/PROBLEM_STATEMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Demo script](docs/DEMO_SCRIPT.md)
- [ML service](ml/README.md)

## Scripts

```bash
npm run dev
npm run build
npm run ml:setup     # catalog + embeddings
npm run ml:serve     # FastAPI ranker
npm run demo:api     # smoke test (needs app + preferably ml:serve)
```

## Stack

Next.js 16 · TypeScript · Tailwind CSS 4 · Razorpay Node SDK · file-backed merchant state

## License

MIT — built for the Razorpay AI Buildathon.

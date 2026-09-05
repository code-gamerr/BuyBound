# AI Commerce Growth — ML service

## Phase 1 — Pretrained retrieval (BLaIR)

Default model: [`hyp1231/blair-roberta-base`](https://huggingface.co/hyp1231/blair-roberta-base)

```bash
.\.venv\Scripts\activate
pip install -r ml/requirements.txt
$env:MODEL_ID="hyp1231/blair-roberta-base"
python ml/generate_catalog.py   # or: python ml/load_catalog.py path/to/catalog.csv
python ml/embed_catalog.py
python ml/server.py             # :8001
```

CPU fallback: `$env:MODEL_ID="sentence-transformers/all-MiniLM-L6-v2"`

## Phase 2 — Real transactions → reactivation model

```bash
# UCI Online Retail II; no API key or paid access required
python ml/train_reactivation.py

# Optional local workbook/CSV with the UCI column contract
python ml/train_reactivation.py --input data/datasets/online_retail_II.xlsx

# Legacy eligible-interaction compatibility path
python ml/ingest_user_dataset.py path/to/your.csv
python ml/train_conversion.py

# Hot-swap without restarting Next.js
curl -X POST http://127.0.0.1:8001/reload
```

The reactivation pipeline converts GBP to INR with a fixed documented rate of
105 INR/GBP; it is not live FX. Product categories are approximate keyword
buckets derived from `Description` and are not authoritative merchant taxonomy.
Features use only transactions at or before the cutoff; labels use only the
following 90-day window. Training is skipped below 1,000 eligible customers
and inference falls back to the deterministic retention heuristic.

Artifacts:

- `models/catalog_embeddings.npz` — BLaIR vectors
- `models/model_meta.json` — retrieval meta
- `models/reactivation_model.joblib` — P(repeat purchase within 90 days)
- `models/reactivation_metrics.json` — temporal holdout metrics, cleaning counts, and leakage checks
- `models/reactivation_customers.json` — anonymized RFM profiles for demo scoring
- `models/conversion_model.joblib` — legacy per-product compatibility artifact

## Catalog sources

| Command | Source |
| --- | --- |
| `python ml/generate_catalog.py` | Generated India-oriented catalog (180 SKUs) |
| `python ml/load_catalog.py data/datasets/foo.csv` | Your CSV |
| `python ml/load_catalog.py` | Auto-picks first non-session CSV in `data/datasets/` |

"""Embed catalog with pretrained model and save artifacts."""

from __future__ import annotations

import json
import hashlib
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ML_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(ML_DIR))

from embedder import get_embedder  # noqa: E402

CATALOG = ROOT / "data" / "catalog.json"
OUT_DIR = ROOT / "models"
EMB_PATH = OUT_DIR / "catalog_embeddings.npz"
META_PATH = OUT_DIR / "model_meta.json"


def main() -> None:
    if not CATALOG.exists():
        raise SystemExit(f"Missing {CATALOG}. Run: python ml/generate_catalog.py")

    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    products = data["products"]
    texts = [p.get("search_text") or p["name"] for p in products]
    ids = [p["id"] for p in products]

    embedder = get_embedder()
    print(f"Embedding {len(texts)} products with {embedder.model_id} on {embedder.device}…")
    vectors = embedder.embed(texts)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(EMB_PATH, ids=np.array(ids), vectors=vectors.astype(np.float32))
    meta = {
        **embedder.info(),
        "catalog_source": data.get("source"),
        "catalog_hash": hashlib.sha256(CATALOG.read_bytes()).hexdigest(),
        "product_count": len(ids),
        "embedding_dim": int(vectors.shape[1]) if len(vectors) else 0,
        "embeddings_path": str(EMB_PATH.relative_to(ROOT)),
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Saved {EMB_PATH} dim={meta['embedding_dim']}")
    print(f"Saved {META_PATH}")


if __name__ == "__main__":
    main()

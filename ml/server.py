"""FastAPI ML service: BLaIR retrieval + optional conversion head (Phase 2 hot-swap)."""

from __future__ import annotations

import json
import hashlib
import os
import sys
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

ML_DIR = Path(__file__).resolve().parent
ROOT = ML_DIR.parent
sys.path.insert(0, str(ML_DIR))

from conversion import (  # noqa: E402
    conversion_available,
    conversion_load_error,
    load_conversion,
    predict_purchase,
)
from reactivation import (  # noqa: E402
    load_reactivation,
    predict_reactivation,
    reactivation_load_error,
)
from embedder import get_embedder  # noqa: E402

CATALOG = ROOT / "data" / "catalog.json"
EMB_PATH = ROOT / "models" / "catalog_embeddings.npz"
META_PATH = ROOT / "models" / "model_meta.json"
METRICS_PATH = ROOT / "models" / "metrics.json"
REACTIVATION_METRICS_PATH = ROOT / "models" / "reactivation_metrics.json"

app = FastAPI(title="AI Commerce Growth — ML Ranker", version="0.2.0")

_ids: np.ndarray | None = None
_vectors: np.ndarray | None = None
_products: dict[str, dict] = {}


def _load_artifacts() -> None:
    global _ids, _vectors, _products
    if not CATALOG.exists():
        raise FileNotFoundError("data/catalog.json missing — run generate_catalog.py or load_catalog.py")
    products = json.loads(CATALOG.read_text(encoding="utf-8"))["products"]
    _products = {p["id"]: p for p in products}

    meta = json.loads(META_PATH.read_text(encoding="utf-8")) if META_PATH.exists() else {}
    catalog_hash = hashlib.sha256(CATALOG.read_bytes()).hexdigest()
    artifact_is_current = (
        meta.get("catalog_hash") == catalog_hash
        and meta.get("product_count") == len(products)
    )
    if EMB_PATH.exists() and artifact_is_current:
        data = np.load(EMB_PATH, allow_pickle=True)
        candidate_ids = data["ids"]
        candidate_vectors = data["vectors"].astype(np.float32)
        ids_match = (
            len(candidate_ids) == len(products)
            and len(set(map(str, candidate_ids))) == len(candidate_ids)
            and set(map(str, candidate_ids)) == set(_products)
            and len(candidate_vectors) == len(candidate_ids)
        )
        if ids_match:
            _ids = candidate_ids
            _vectors = candidate_vectors
        else:
            artifact_is_current = False
    if not artifact_is_current:
        _ids = np.array([p["id"] for p in products])
        embedder = get_embedder()
        texts = [p.get("search_text") or p["name"] for p in products]
        _vectors = embedder.embed(texts).astype(np.float32)

    load_conversion(force=True)
    load_reactivation(force=True)


@app.on_event("startup")
def startup() -> None:
    _load_artifacts()


class RankRequest(BaseModel):
    query: str
    top_k: int = Field(default=8, ge=1, le=50)
    category: str | None = None
    color: str | None = None
    size: str | None = None
    max_price: float | None = None
    max_delivery_days: int | None = None
    discount: float | None = None


class EmbedRequest(BaseModel):
    texts: list[str]


class PredictRequest(BaseModel):
    price: float | None = None
    discount: float | None = None
    category: str | None = None
    price_gap: float | None = None
    delivery_gap: float | None = None
    category_match: float | None = None
    attribute_match_score: float | None = None
    product_review_score: float | None = None
    buyer_category_affinity: float | None = None
    discount_applied: float | None = None
    delivery_days: float | None = None
    max_price: float | None = None
    max_delivery_days: float | None = None
    product_id: str | None = None
    similarity: float | None = None


class ReactivationRequest(BaseModel):
    recency_days: float
    frequency: float
    monetary_total: float
    avg_order_value: float
    tenure_days: float
    distinct_products: float
    country: str


def _model_payload() -> dict[str, Any]:
    if META_PATH.exists():
        meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    else:
        meta = get_embedder().info()
    metrics = None
    if METRICS_PATH.exists():
        metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    conversion_bundle = load_conversion()
    meta["conversion_model_loaded"] = conversion_bundle is not None
    meta["conversion_model_version"] = (
        conversion_bundle.get("model_version") if conversion_bundle else None
    )
    meta["conversion_load_error"] = conversion_load_error()
    meta["conversion_metrics"] = metrics
    reactivation_metrics = (
        json.loads(REACTIVATION_METRICS_PATH.read_text(encoding="utf-8"))
        if REACTIVATION_METRICS_PATH.exists()
        else None
    )
    reactivation_bundle = load_reactivation()
    meta["reactivation_model_loaded"] = reactivation_bundle is not None
    meta["reactivation_model_version"] = (
        reactivation_bundle.get("model_version") if reactivation_bundle else None
    )
    meta["reactivation_load_error"] = reactivation_load_error()
    meta["reactivation_metrics"] = reactivation_metrics
    return meta


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "products_loaded": len(_products),
        "embeddings_loaded": _vectors is not None,
        "conversion_loaded": conversion_available(),
        "reactivation_loaded": load_reactivation() is not None,
        "model": _model_payload(),
    }


@app.get("/model")
def model_info() -> dict[str, Any]:
    return _model_payload()


@app.post("/reactivation")
def reactivation(req: ReactivationRequest) -> dict[str, Any]:
    result = predict_reactivation(req.model_dump())
    result["model"] = _model_payload()
    return result


@app.post("/reload")
def reload_artifacts() -> dict[str, Any]:
    """Hot-swap embeddings + conversion model without restarting UX."""
    get_embedder(force_reload=True)
    _load_artifacts()
    return {"ok": True, "model": _model_payload()}


@app.post("/embed")
def embed(req: EmbedRequest) -> dict[str, Any]:
    emb = get_embedder().embed(req.texts)
    return {"model": get_embedder().info(), "vectors": emb.tolist()}


@app.post("/predict")
def predict(req: PredictRequest) -> dict[str, Any]:
    values = req.model_dump()
    if values.get("category") is not None:
        values["category"] = _normalized_category({"category": values["category"]})
    product_price = float(values.get("price") or 0)
    max_price = values.get("max_price")
    max_delivery = values.get("max_delivery_days")
    values["price_gap"] = (
        float(values["price_gap"])
        if values.get("price_gap") is not None
        else (
            (float(max_price) - product_price) / max(float(max_price), 1)
            if max_price is not None
            else 0.0
        )
    )
    values["delivery_gap"] = (
        float(values["delivery_gap"])
        if values.get("delivery_gap") is not None
        else (
            (float(max_delivery) - float(values["delivery_days"]))
            / max(float(max_delivery), 1)
            if max_delivery is not None and values.get("delivery_days") is not None
            else 0.0
        )
    )
    if values.get("discount_applied") is None and values.get("discount") is not None:
        values["discount_applied"] = float(values["discount"])
    out = predict_purchase(values)
    out["model"] = _model_payload()
    return out


@app.post("/rank")
def rank(req: RankRequest) -> dict[str, Any]:
    if _vectors is None or _ids is None:
        raise HTTPException(503, "Embeddings not loaded")

    # Ensure embedder matches cached embedding dim when possible
    q = get_embedder().embed([req.query])[0]
    if q.shape[0] != _vectors.shape[1]:
        raise HTTPException(
            500,
            f"Embedding dim mismatch: query={q.shape[0]} catalog={_vectors.shape[1]}. "
            "Re-run ml:embed with the same MODEL_ID, then POST /reload.",
        )

    scores = _vectors @ q

    ranked_idx = np.argsort(-scores)
    requested_category = (
        _normalized_category({"category": req.category}) if req.category else None
    )
    results: list[dict[str, Any]] = []
    for idx in ranked_idx:
        pid = str(_ids[idx])
        product = _products.get(pid)
        if not product:
            continue
        product_category = _normalized_category(product)
        if requested_category and product_category != requested_category:
            if product.get("category") == "accessory":
                continue
            if requested_category not in (product.get("tags") or []) and requested_category != product_category:
                continue
        if req.color and product.get("color") != req.color:
            continue
        if req.size and product.get("size") != req.size:
            continue
        if req.max_price is not None and float(product.get("price") or 0) > req.max_price:
            continue
        if req.max_delivery_days is not None:
            delivery = product.get("delivery_days")
            if delivery is None or int(delivery) > req.max_delivery_days:
                continue

        sim = float(scores[idx])
        discount = float(req.discount or 0)
        conv = predict_purchase(
            {
                "price": float(product.get("price") or 0),
                "discount": discount,
                "category": product_category,
                "max_price": req.max_price,
                "max_delivery_days": req.max_delivery_days,
                "delivery_days": product.get("delivery_days"),
                "category_match": 1,
                "attribute_match_score": 1.15 if req.color or req.size else 1,
                "product_review_score": float(product.get("ai_score") or 50) / 100,
                "buyer_category_affinity": 0.75,
                "discount_applied": discount,
            }
        )
        p_purchase = conv.get("p_purchase")
        combined = sim
        if p_purchase is not None:
            combined = 0.55 * sim + 0.45 * float(p_purchase)

        results.append(
            {
                "product_id": pid,
                "similarity": sim,
                "p_purchase": p_purchase,
                "combined_score": float(combined),
                "product": product,
            }
        )
        if len(results) >= req.top_k * 3:
            break

    results.sort(
        key=lambda r: (
            -(r.get("combined_score") or r["similarity"]),
            str(r["product_id"]),
        )
    )
    results = results[: req.top_k]

    return {
        "query": req.query,
        "model": _model_payload(),
        "results": results,
    }


def _normalized_category(product: dict[str, Any]) -> str:
    raw = str(product.get("category") or "").strip().lower()
    return {
        "sports": "running_shoes",
        "electronics": "laptop",
        "fashion": "gift",
        "beauty": "gift",
        "home": "gift",
    }.get(raw, raw)


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("ML_PORT", "8001"))
    # Import string must work when launched as python ml/server.py
    uvicorn.run(app, host="127.0.0.1", port=port, reload=False)

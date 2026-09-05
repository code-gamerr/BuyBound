"""Load and explain the LogisticRegression conversion model."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "models" / "conversion_model.joblib"

FEATURES = [
    "price_gap",
    "delivery_gap",
    "category_match",
    "attribute_match_score",
    "product_review_score",
    "buyer_category_affinity",
    "discount_applied",
]
_bundle: dict[str, Any] | None = None
_load_error: str | None = None


def load_conversion(force: bool = False) -> dict[str, Any] | None:
    global _bundle, _load_error
    if force or _bundle is None:
        if not MODEL_PATH.exists():
            _bundle = None
            _load_error = "model file missing"
            return None
        try:
            _bundle = joblib.load(MODEL_PATH)
            _load_error = None
        except Exception as exc:  # corrupt/version-incompatible artifacts are fallbacks
            _bundle = None
            _load_error = f"{type(exc).__name__}: {exc}"
    return _bundle


def conversion_available() -> bool:
    return load_conversion() is not None


def conversion_load_error() -> str | None:
    load_conversion()
    return _load_error


def predict_purchase(features: dict[str, Any]) -> dict[str, Any]:
    bundle = load_conversion()
    if bundle is None:
        return {
            "available": False,
            "p_purchase": None,
            "fallback": "elasticity",
            "fallback_reason": conversion_load_error(),
        }

    feature_names = bundle.get("features", FEATURES)
    model_categories = bundle.get(
        "model_categories", ["running_shoes", "laptop", "gift"]
    )
    category = features.get("category")
    if model_categories and category is not None and category not in model_categories:
        return {
            "available": False,
            "p_purchase": None,
            "fallback": "elasticity",
            "fallback_reason": f"no trained examples for category: {category}",
        }
    missing = [column for column in feature_names if column not in features]
    if missing:
        return {
            "available": False,
            "p_purchase": None,
            "fallback": "elasticity",
            "fallback_reason": f"missing observable features: {', '.join(missing)}",
        }
    row = {column: float(features.get(column, 0.0)) for column in feature_names}
    if not np.isfinite(np.array(list(row.values()), dtype=float)).all():
        return {
            "available": False,
            "p_purchase": None,
            "fallback": "elasticity",
            "fallback_reason": "observable features must be finite",
        }
    X = pd.DataFrame([row], columns=feature_names)
    try:
        probability = float(bundle["pipeline"].predict_proba(X)[0, 1])
    except Exception as exc:
        return {
            "available": False,
            "p_purchase": None,
            "fallback": "elasticity",
            "fallback_reason": f"model inference failed: {type(exc).__name__}",
        }

    top_features: list[dict[str, float | str]] = []
    try:
        pipeline = bundle["pipeline"]
        classifier = pipeline.named_steps["clf"]
        transformed = pipeline.named_steps["scale"].transform(X)[0]
        contributions = transformed * classifier.coef_[0]
        ranked = np.argsort(np.abs(contributions))[::-1][:3]
        top_features = [
            {
                "feature": str(feature_names[index]),
                "contribution": float(contributions[index]),
            }
            for index in ranked
        ]
    except Exception:
        top_features = []

    threshold = float(bundle.get("operating_threshold", 0.5))
    return {
        "available": True,
        "p_purchase": probability,
        "would_purchase": probability >= threshold,
        "operating_threshold": threshold,
        "model_version": bundle.get("model_version"),
        "top_contributing_features": top_features,
    }

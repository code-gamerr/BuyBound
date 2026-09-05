"""Load and explain the real-data customer reactivation model."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "models" / "reactivation_model.joblib"
FEATURES = [
    "recency_days",
    "frequency",
    "monetary_total",
    "avg_order_value",
    "tenure_days",
    "distinct_products",
    "country",
]
_bundle: dict[str, Any] | None = None
_load_error: str | None = None


def load_reactivation(force: bool = False) -> dict[str, Any] | None:
    global _bundle, _load_error
    if _bundle is not None and not force:
        return _bundle
    if not MODEL_PATH.exists():
        _bundle = None
        _load_error = "reactivation model file missing"
        return None
    try:
        _bundle = joblib.load(MODEL_PATH)
        _load_error = None
    except Exception as exc:
        _bundle = None
        _load_error = f"{type(exc).__name__}: {exc}"
    return _bundle


def reactivation_load_error() -> str | None:
    load_reactivation()
    return _load_error


def predict_reactivation(features: dict[str, Any]) -> dict[str, Any]:
    bundle = load_reactivation()
    if bundle is None:
        return {
            "available": False,
            "p_repeat_purchase": None,
            "fallback": "retention_heuristic",
            "fallback_reason": reactivation_load_error(),
        }
    feature_names = bundle.get("features", FEATURES)
    missing = [name for name in feature_names if name not in features]
    if missing:
        return {
            "available": False,
            "p_repeat_purchase": None,
            "fallback": "retention_heuristic",
            "fallback_reason": f"missing customer features: {', '.join(missing)}",
        }
    if (
        float(features.get("frequency", 0) or 0) <= 0
        or float(features.get("monetary_total", 0) or 0) <= 0
    ):
        return {
            "available": False,
            "p_repeat_purchase": None,
            "fallback": "retention_heuristic",
            "fallback_reason": "cold-start customer has no purchase history",
        }
    row = {name: features[name] for name in feature_names}
    numeric = np.array(
        [float(row[name]) for name in bundle.get("numeric_features", feature_names[:-1])],
        dtype=float,
    )
    if not np.isfinite(numeric).all():
        return {
            "available": False,
            "p_repeat_purchase": None,
            "fallback": "retention_heuristic",
            "fallback_reason": "customer features must be finite",
        }
    X = pd.DataFrame([row], columns=feature_names)
    try:
        probability = float(bundle["pipeline"].predict_proba(X)[0, 1])
    except Exception as exc:
        return {
            "available": False,
            "p_repeat_purchase": None,
            "fallback": "retention_heuristic",
            "fallback_reason": f"model inference failed: {type(exc).__name__}",
        }
    top_features: list[dict[str, float | str]] = []
    try:
        preprocessor = bundle["pipeline"].named_steps["preprocess"]
        classifier = bundle["pipeline"].named_steps["clf"]
        transformed = preprocessor.transform(X)[0]
        names = preprocessor.get_feature_names_out()
        contributions = transformed * classifier.coef_[0]
        for index in np.argsort(np.abs(contributions))[::-1][:5]:
            top_features.append(
                {"feature": str(names[index]), "contribution": float(contributions[index])}
            )
    except Exception:
        pass
    threshold = float(bundle.get("operating_threshold", 0.5))
    return {
        "available": True,
        "p_repeat_purchase": probability,
        "would_reactivate": probability >= threshold,
        "operating_threshold": threshold,
        "model_version": bundle.get("model_version"),
        "top_contributing_features": top_features,
    }

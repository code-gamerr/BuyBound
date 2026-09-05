"""Train the eligible buyer/product LogisticRegression propensity model."""

from __future__ import annotations

import hashlib
import json
import logging
import argparse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from generate_sample_interactions import (
    FEATURES,
    META_PATH,
    OUT_PATH,
    generate_dataset,
)

ROOT = Path(__file__).resolve().parents[1]
INTERACTIONS = OUT_PATH
OUT_MODEL = ROOT / "models" / "conversion_model.joblib"
OUT_METRICS = ROOT / "models" / "metrics.json"
DEFAULT_OPERATING_THRESHOLD = 0.5
MIN_ELIGIBLE_ROWS = 1_000
HIDDEN_FIELDS = {
    "buyer.hidden",
    "hidden",
    "brand_affinity",
    "price_sensitivity",
    "review_sensitivity",
    "impulsiveness",
}
POST_OUTCOME_FIELDS = {
    "converted",
    "purchased",
    "payment_status",
    "order_status",
    "revenue",
    "conversion_probability",
    "would_purchase",
    "payment_id",
    "order_id",
}
logger = logging.getLogger("train_conversion")


def assert_no_leakage(frame: pd.DataFrame, feature_columns: list[str] = FEATURES) -> None:
    leaked_hidden = HIDDEN_FIELDS.intersection(frame.columns)
    if leaked_hidden:
        raise AssertionError(f"Hidden ground-truth fields leaked into dataframe: {sorted(leaked_hidden)}")
    leaked_outcomes = POST_OUTCOME_FIELDS.intersection(feature_columns)
    if leaked_outcomes:
        raise AssertionError(f"Post-outcome fields leaked into X: {sorted(leaked_outcomes)}")
    leaked_columns = POST_OUTCOME_FIELDS.intersection(frame.columns) - {"converted"}
    if leaked_columns:
        raise AssertionError(
            f"Post-outcome fields are not permitted in training data: {sorted(leaked_columns)}"
        )
    missing = set(feature_columns).difference(frame.columns)
    if missing:
        raise AssertionError(f"Required observable features missing: {sorted(missing)}")


def calibration_by_decile(y_true: pd.Series, probabilities: np.ndarray) -> list[dict[str, float | int]]:
    frame = pd.DataFrame({"actual": y_true.to_numpy(), "predicted": probabilities})
    frame["decile"] = pd.qcut(
        frame["predicted"].rank(method="first"),
        q=min(10, len(frame)),
        labels=False,
    )
    table: list[dict[str, float | int]] = []
    for decile, group in frame.groupby("decile", sort=True):
        table.append(
            {
                "decile": int(decile) + 1,
                "count": int(len(group)),
                "predicted_mean": float(group["predicted"].mean()),
                "actual_rate": float(group["actual"].mean()),
            }
        )
    return table


def _safe_auc(y_true: pd.Series, probabilities: np.ndarray) -> float | None:
    return float(roc_auc_score(y_true, probabilities)) if y_true.nunique() > 1 else None


def _safe_log_loss(y_true: pd.Series, probabilities: np.ndarray) -> float | None:
    return (
        float(log_loss(y_true, np.clip(probabilities, 1e-7, 1 - 1e-7)))
        if y_true.nunique() > 1
        else None
    )


def fallback_required(eligible_rows: int) -> bool:
    return eligible_rows < MIN_ELIGIBLE_ROWS


def select_operating_threshold(
    y_true: pd.Series, probabilities: np.ndarray
) -> float:
    candidates = np.unique(np.round(np.linspace(0.05, 0.95, 91), 3))
    scores = [
        f1_score(y_true, probabilities >= threshold, zero_division=0)
        for threshold in candidates
    ]
    best_index = int(np.argmax(scores))
    return float(candidates[best_index])


def load_interactions(path: Path = INTERACTIONS) -> pd.DataFrame:
    frame = pd.read_csv(path)
    missing_columns = set(FEATURES + ["converted"]).difference(frame.columns)
    if missing_columns:
        raise ValueError(
            f"Invalid interactions dataset; missing columns: {sorted(missing_columns)}"
        )
    return frame


def main() -> None:
    parser = argparse.ArgumentParser(description="Train conversion propensity model")
    parser.add_argument(
        "--synthetic",
        action="store_true",
        help="Regenerate deterministic buyer/product training data",
    )
    args = parser.parse_args()
    attempts = 0
    if args.synthetic or not INTERACTIONS.exists():
        frame, attempts = generate_dataset(target_rows=10_000)
        frame.to_csv(INTERACTIONS, index=False)
        META_PATH.write_text(
            json.dumps(
                {
                    "source": "buyer_simulator_catalog",
                    "rows": len(frame),
                    "eligible_rows": len(frame),
                    "raw_evaluation_attempts": attempts,
                    "rejected_pairs": max(0, attempts - len(frame)),
                    "converted_rate": round(float(frame["converted"].mean()), 4),
                    "seed": 42,
                    "model_categories": ["running_shoes", "laptop", "gift"],
                },
                indent=2,
            ),
            encoding="utf-8",
        )
    else:
        frame = load_interactions()
        metadata = (
            json.loads(META_PATH.read_text(encoding="utf-8"))
            if META_PATH.exists()
            else {}
        )
        attempts = int(
            metadata.get("raw_evaluation_attempts", metadata.get("generation_attempts", 0))
        )
    metadata = (
        json.loads(META_PATH.read_text(encoding="utf-8"))
        if META_PATH.exists()
        else {}
    )
    assert_no_leakage(frame)
    if "converted" not in frame.columns:
        raise SystemExit("Generated interactions must contain converted")
    if not np.isfinite(frame[FEATURES].to_numpy(dtype=float)).all():
        raise SystemExit("Interactions contain non-finite observable features")

    class_counts = frame["converted"].astype(int).value_counts()
    if fallback_required(len(frame)) or len(class_counts) < 2 or class_counts.min() < 2:
        if OUT_MODEL.exists():
            OUT_MODEL.unlink()
        reason = (
            f"Only {len(frame)} eligible examples; minimum is {MIN_ELIGIBLE_ROWS}."
            if fallback_required(len(frame))
            else "Insufficient class diversity for a stratified conversion model."
        )
        metrics = {
            "status": "fallback",
            "fallback_reason": reason,
            "eligible_rows": int(len(frame)),
            "generation_attempts": attempts,
            "model_type": "elasticity_fallback",
            "features": FEATURES,
            "operating_threshold": DEFAULT_OPERATING_THRESHOLD,
            "class_counts": {str(k): int(v) for k, v in class_counts.items()},
        }
        OUT_METRICS.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
        logger.warning(metrics["fallback_reason"])
        return
    positive_rate = float(frame["converted"].mean())
    if positive_rate < 0.05 or positive_rate > 0.95:
        logger.warning("Severe class imbalance detected: positive_rate=%s", positive_rate)

    X = frame[FEATURES].copy()
    y = frame["converted"].astype(int)
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )
    pipe = Pipeline(
        [
            ("scale", StandardScaler()),
            ("clf", LogisticRegression(max_iter=1000, random_state=42)),
        ]
    )
    pipe.fit(X_train, y_train)
    train_probabilities = pipe.predict_proba(X_train)[:, 1]
    test_probabilities = pipe.predict_proba(X_test)[:, 1]
    operating_threshold = select_operating_threshold(y_train, train_probabilities)
    test_predictions = (test_probabilities >= operating_threshold).astype(int)

    test_auc = _safe_auc(y_test, test_probabilities)
    if test_auc is not None and test_auc <= 0.5:
        logger.warning("Test AUC is at or below 0.5; the feature contract may be broken.")
    if test_auc is not None and test_auc >= 0.95:
        logger.warning("Test AUC is at or above 0.95; inspect for leakage.")

    generated_at = datetime.now(timezone.utc).isoformat()
    snapshot_hash = hashlib.sha256(
        frame.to_csv(index=False).encode("utf-8")
    ).hexdigest()
    model_version = f"{snapshot_hash[:16]}-{generated_at.replace(':', '').replace('+00:00', 'Z')}"
    metrics: dict[str, Any] = {
        "status": "trained",
        "model_type": "LogisticRegression",
        "features": FEATURES,
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "eligible_rows": int(len(frame)),
        "dataset_source": (
            json.loads(META_PATH.read_text(encoding="utf-8")).get("source")
            if META_PATH.exists()
            else "unknown"
        ),
        "raw_evaluation_attempts": attempts,
        "generation_attempts": attempts,
        "random_seed": 42,
        "test_size": 0.2,
        "operating_threshold": operating_threshold,
        "train_auc_roc": _safe_auc(y_train, train_probabilities),
        "test_auc_roc": test_auc,
        "train_log_loss": _safe_log_loss(y_train, train_probabilities),
        "test_log_loss": _safe_log_loss(y_test, test_probabilities),
        "precision_at_operating_threshold": float(
            precision_score(y_test, test_predictions, zero_division=0)
        ),
        "recall_at_operating_threshold": float(
            recall_score(y_test, test_predictions, zero_division=0)
        ),
        "accuracy_at_operating_threshold": float(accuracy_score(y_test, test_predictions)),
        "positive_rate_test": float(y_test.mean()),
        "class_counts": {str(k): int(v) for k, v in y.value_counts().items()},
        "calibration_by_decile": calibration_by_decile(y_test, test_probabilities),
        "model_version": model_version,
        "training_snapshot_hash": snapshot_hash,
        "generated_at": generated_at,
        "trained_at": generated_at,
        "artifact": str(OUT_MODEL.relative_to(ROOT)),
    }
    bundle = {
        "pipeline": pipe,
        "features": FEATURES,
        "model_version": model_version,
        "operating_threshold": operating_threshold,
        "training_snapshot_hash": snapshot_hash,
        "generated_at": generated_at,
        "model_categories": metadata.get(
            "model_categories", ["running_shoes", "laptop", "gift"]
        ),
    }
    OUT_MODEL.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, OUT_MODEL)
    OUT_METRICS.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))
    print(f"Saved {OUT_MODEL}")
    print(f"Saved {OUT_METRICS}")


if __name__ == "__main__":
    main()

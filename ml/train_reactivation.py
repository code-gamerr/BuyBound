"""Train a real-data customer reactivation propensity model.

The model predicts whether an identified customer will place another valid
order in the 90-day window after a temporal cutoff. It uses UCI Online Retail
II by default and has no API-key dependency.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import logging
import re
import urllib.request
import zipfile
from datetime import timedelta
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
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
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_RAW_PATH = ROOT / "data" / "datasets" / "online_retail_II.xlsx"
MODEL_PATH = ROOT / "models" / "reactivation_model.joblib"
METRICS_PATH = ROOT / "models" / "reactivation_metrics.json"
CUSTOMERS_PATH = ROOT / "models" / "reactivation_customers.json"
WINDOW_DAYS = 90
FX_RATE_GBP_TO_INR = 105.0
RANDOM_SEED = 42
MIN_CUSTOMERS = 1000
logger = logging.getLogger("train_reactivation")

NUMERIC_FEATURES = [
    "recency_days",
    "frequency",
    "monetary_total",
    "avg_order_value",
    "tenure_days",
    "distinct_products",
]
FEATURES = [*NUMERIC_FEATURES, "country"]
NON_PRODUCT_CODES = {
    "POST",
    "POSTAGE",
    "DOT",
    "M",
    "BANK CHARGES",
    "BANKCHARGES",
    "AMAZONFEE",
    "AMAZON FEE",
    "GIFT CARD",
    "GIFT_CARD",
    "SAMPLES",
    "D",
}
CATEGORY_BUCKETS = {
    "electronics": ("laptop", "computer", "phone", "camera", "speaker", "electronics"),
    "home": ("home", "kitchen", "lamp", "chair", "table", "storage"),
    "fashion": ("shirt", "dress", "shoe", "bag", "jewelry", "fashion"),
    "gift": ("gift", "card", "present"),
}


def _normalized_column(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value).lower())


def _rename_columns(frame: pd.DataFrame) -> pd.DataFrame:
    aliases = {
        "invoice": {"invoice", "invoiceno", "invoicenumber"},
        "stock_code": {"stockcode", "stocknumber"},
        "description": {"description", "productdescription"},
        "quantity": {"quantity", "qty"},
        "invoice_date": {"invoicedate", "date"},
        "price": {"price", "unitprice"},
        "customer_id": {"customerid", "customer", "customeridno"},
        "country": {"country", "customer_country"},
    }
    lookup = {_normalized_column(column): column for column in frame.columns}
    selected: dict[str, str] = {}
    for target, candidates in aliases.items():
        for candidate in candidates:
            if candidate in lookup:
                selected[target] = lookup[candidate]
                break
    missing = set(aliases).difference(selected)
    if missing:
        raise ValueError(f"Retail dataset is missing columns: {sorted(missing)}")
    return frame.rename(columns={source: target for target, source in selected.items()})


def load_retail_frame(path: Path | None = None) -> pd.DataFrame:
    """Load a local workbook/CSV, ucimlrepo, or the public UCI zip fallback."""
    if path:
        if not path.exists():
            raise FileNotFoundError(path)
        if path.suffix.lower() == ".csv":
            return _rename_columns(pd.read_csv(path))
        sheets = pd.read_excel(path, sheet_name=None)
        return _rename_columns(pd.concat(sheets.values(), ignore_index=True))

    if DEFAULT_RAW_PATH.exists():
        return load_retail_frame(DEFAULT_RAW_PATH)

    try:
        from ucimlrepo import fetch_ucirepo  # type: ignore

        dataset = fetch_ucirepo(id=502)
        return _rename_columns(dataset.data.original.copy())
    except Exception as exc:
        logger.warning("ucimlrepo unavailable: %s; using direct UCI download", exc)

    url = "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip"
    with urllib.request.urlopen(url, timeout=120) as response:
        archive = zipfile.ZipFile(io.BytesIO(response.read()))
    workbook_names = [
        name for name in archive.namelist() if name.lower().endswith((".xlsx", ".xls"))
    ]
    if not workbook_names:
        raise RuntimeError("UCI download did not contain an Excel workbook")
    workbook = archive.read(workbook_names[0])
    sheets = pd.read_excel(io.BytesIO(workbook), sheet_name=None)
    return _rename_columns(pd.concat(sheets.values(), ignore_index=True))


def _is_non_product(code: str) -> bool:
    normalized = str(code).strip().upper()
    return (
        normalized in NON_PRODUCT_CODES
        or normalized.startswith("GIFT")
        or normalized.startswith("C2")
    )


def _bucket_category(description: str) -> str:
    text = str(description).lower()
    for category, keywords in CATEGORY_BUCKETS.items():
        if any(keyword in text for keyword in keywords):
            return category
    return "other"


def clean_transactions(frame: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    data = frame.copy()
    data["invoice"] = data["invoice"].astype(str).str.strip()
    data["stock_code"] = data["stock_code"].astype(str).str.strip()
    data["customer_id"] = data["customer_id"].replace(
        {"": np.nan, "nan": np.nan, "None": np.nan}
    )
    data["invoice_date"] = pd.to_datetime(data["invoice_date"], errors="coerce")
    data["quantity"] = pd.to_numeric(data["quantity"], errors="coerce")
    data["price"] = pd.to_numeric(data["price"], errors="coerce")
    counters = {
        "raw_rows": int(len(data)),
        "dropped_missing_customer_id": int(data["customer_id"].isna().sum()),
        "dropped_cancelled_invoices": int(
            data["invoice"].str.upper().str.startswith("C").sum()
        ),
        "dropped_non_product_codes": int(data["stock_code"].map(_is_non_product).sum()),
        "dropped_negative_quantity_or_price": int(
            ((data["quantity"] <= 0) | (data["price"] <= 0)).fillna(True).sum()
        ),
        "dropped_invalid_dates": int(data["invoice_date"].isna().sum()),
    }
    valid = (
        data["customer_id"].notna()
        & ~data["invoice"].str.upper().str.startswith("C")
        & ~data["stock_code"].map(_is_non_product)
        & data["quantity"].gt(0)
        & data["price"].gt(0)
        & data["invoice_date"].notna()
    )
    cleaned = data.loc[valid].copy()
    cleaned["customer_id"] = cleaned["customer_id"].astype(str)
    cleaned["line_total_inr"] = (
        cleaned["quantity"] * cleaned["price"] * FX_RATE_GBP_TO_INR
    )
    cleaned["category"] = cleaned["description"].map(_bucket_category)
    counters["remaining_valid_transaction_rows"] = int(len(cleaned))
    return cleaned, counters


def build_customer_dataset(
    transactions: pd.DataFrame,
    cutoff: pd.Timestamp | None = None,
    window_days: int = WINDOW_DAYS,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    if transactions.empty:
        raise ValueError("No valid transactions remain after cleaning")
    cutoff = cutoff or (
        transactions["invoice_date"].min()
        + (transactions["invoice_date"].max() - transactions["invoice_date"].min())
        * 0.75
    )
    cutoff = pd.Timestamp(cutoff)
    end = cutoff + timedelta(days=window_days)
    before = transactions[transactions["invoice_date"] <= cutoff].copy()
    future = transactions[
        (transactions["invoice_date"] > cutoff)
        & (transactions["invoice_date"] <= end)
    ].copy()
    if before.empty:
        raise ValueError("No customer history exists before the selected cutoff")

    grouped = before.groupby("customer_id", sort=True)
    features = grouped.agg(
        feature_max_date=("invoice_date", "max"),
        first_purchase_date=("invoice_date", "min"),
        frequency=("invoice", "nunique"),
        monetary_total=("line_total_inr", "sum"),
        distinct_products=("stock_code", "nunique"),
        country=("country", "last"),
        category=(
            "category",
            lambda values: values.mode().iat[0] if not values.mode().empty else "other",
        ),
    )
    features["recency_days"] = (cutoff - features["feature_max_date"]).dt.days
    features["tenure_days"] = (
        cutoff - features["first_purchase_date"]
    ).dt.days.clip(lower=0)
    features["avg_order_value"] = (
        features["monetary_total"] / features["frequency"].clip(lower=1)
    )
    future_customers = set(future["customer_id"].unique())
    features["label"] = features.index.to_series().isin(future_customers).astype(int)
    label_dates = future.groupby("customer_id")["invoice_date"].min()
    features["label_min_date"] = features.index.to_series().map(label_dates)
    features["country"] = features["country"].fillna("Unknown").astype(str)
    features = features.reset_index()
    features["customer_id"] = features["customer_id"].astype(str)
    metadata = {
        "cutoff": cutoff.isoformat(),
        "window_days": window_days,
        "window_end": end.isoformat(),
        "customers_before_cutoff": int(len(features)),
        "positive_customers": int(features["label"].sum()),
        "negative_customers": int((features["label"] == 0).sum()),
        "fx_rate_gbp_to_inr": FX_RATE_GBP_TO_INR,
        "category_bucketing": {
            "method": "approximate keyword buckets from Description",
            "authoritative": False,
            "buckets": sorted((*CATEGORY_BUCKETS.keys(), "other")),
        },
        "temporal_leakage_check": {
            "max_feature_date": features["feature_max_date"].max().isoformat(),
            "min_label_date": (
                features["label_min_date"].dropna().min().isoformat()
                if features["label_min_date"].notna().any()
                else None
            ),
            "max_feature_date_le_cutoff": bool(
                features["feature_max_date"].max() <= cutoff
            ),
            "min_label_date_gt_cutoff": bool(
                not features["label_min_date"].notna().any()
                or features["label_min_date"].dropna().min() > cutoff
            ),
        },
    }
    return features, metadata


def _calibration(y_true: pd.Series, probabilities: np.ndarray) -> list[dict[str, Any]]:
    frame = pd.DataFrame({"actual": y_true.to_numpy(), "predicted": probabilities})
    frame["decile"] = pd.qcut(
        frame["predicted"].rank(method="first"),
        q=min(10, len(frame)),
        labels=False,
    )
    return [
        {
            "decile": int(decile) + 1,
            "count": int(len(group)),
            "predicted_mean": float(group["predicted"].mean()),
            "actual_rate": float(group["actual"].mean()),
        }
        for decile, group in frame.groupby("decile", sort=True)
    ]


def _threshold(y_true: pd.Series, probabilities: np.ndarray) -> float:
    candidates = np.unique(np.round(np.linspace(0.05, 0.95, 91), 3))
    scores = [
        f1_score(y_true, probabilities >= candidate, zero_division=0)
        for candidate in candidates
    ]
    return float(candidates[int(np.argmax(scores))])


def train(frame: pd.DataFrame, metadata: dict[str, Any]) -> dict[str, Any]:
    if len(frame) < MIN_CUSTOMERS or frame["label"].nunique() < 2:
        result = {
            "status": "skipped",
            "task": "customer_reactivation",
            "fallback": "retention_heuristic",
            "fallback_reason": (
                f"Need at least {MIN_CUSTOMERS} customers and both labels; "
                f"got {len(frame)} customers"
            ),
            "model_version": None,
            **metadata,
        }
        logger.warning(result["fallback_reason"])
        MODEL_PATH.unlink(missing_ok=True)
        METRICS_PATH.parent.mkdir(parents=True, exist_ok=True)
        METRICS_PATH.write_text(json.dumps(result, indent=2), encoding="utf-8")
        return result
    train_frame, test_frame = train_test_split(
        frame,
        test_size=0.2,
        random_state=RANDOM_SEED,
        stratify=frame["label"],
    )
    overlap = set(train_frame["customer_id"]) & set(test_frame["customer_id"])
    if overlap:
        raise AssertionError(
            f"Customer IDs overlap between train and test: {sorted(overlap)[:5]}"
        )
    try:
        encoder = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    except TypeError:
        encoder = OneHotEncoder(handle_unknown="ignore", sparse=False)
    pipeline = Pipeline(
        [
            (
                "preprocess",
                ColumnTransformer(
                    [
                        ("numeric", StandardScaler(), NUMERIC_FEATURES),
                        ("country", encoder, ["country"]),
                    ],
                    verbose_feature_names_out=False,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    max_iter=1000,
                    class_weight="balanced",
                    random_state=RANDOM_SEED,
                ),
            ),
        ]
    )
    pipeline.fit(train_frame[FEATURES], train_frame["label"])
    train_prob = pipeline.predict_proba(train_frame[FEATURES])[:, 1]
    test_prob = pipeline.predict_proba(test_frame[FEATURES])[:, 1]
    threshold = _threshold(train_frame["label"], train_prob)
    test_pred = test_prob >= threshold
    train_auc = float(roc_auc_score(train_frame["label"], train_prob))
    test_auc = float(roc_auc_score(test_frame["label"], test_prob))
    auc_quality_flags = {
        "near_chance": test_auc <= 0.55,
        "probable_leakage": test_auc >= 0.95,
    }
    if auc_quality_flags["near_chance"]:
        logger.warning("Test AUC is near chance; model signal may be insufficient")
    if auc_quality_flags["probable_leakage"]:
        logger.warning("Test AUC is unusually high; investigate possible leakage")
    snapshot_hash = hashlib.sha256(
        frame[["customer_id", *FEATURES, "label"]].to_csv(index=False).encode()
    ).hexdigest()
    generated_at = pd.Timestamp.utcnow().isoformat()
    model_version = f"{snapshot_hash[:16]}-{generated_at.replace(':', '').replace('+00:00', 'Z')}"
    transformed_names = pipeline.named_steps["preprocess"].get_feature_names_out()
    coefficients = pipeline.named_steps["clf"].coef_[0]
    top_coefficients = [
        {
            "feature": str(transformed_names[index]),
            "coefficient": float(coefficients[index]),
        }
        for index in np.argsort(np.abs(coefficients))[::-1][:10]
    ]
    result: dict[str, Any] = {
        "status": "trained",
        "model_type": "LogisticRegression",
        "task": "customer_reactivation",
        "features": FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "train_customers": int(len(train_frame)),
        "test_customers": int(len(test_frame)),
        "train_auc_roc": train_auc,
        "test_auc_roc": test_auc,
        "auc_gap": train_auc - test_auc,
        "train_log_loss": float(
            log_loss(train_frame["label"], np.clip(train_prob, 1e-15, 1 - 1e-15))
        ),
        "test_log_loss": float(
            log_loss(test_frame["label"], np.clip(test_prob, 1e-15, 1 - 1e-15))
        ),
        "operating_threshold": threshold,
        "precision_at_operating_threshold": float(
            precision_score(test_frame["label"], test_pred, zero_division=0)
        ),
        "recall_at_operating_threshold": float(
            recall_score(test_frame["label"], test_pred, zero_division=0)
        ),
        "accuracy_at_operating_threshold": float(
            accuracy_score(test_frame["label"], test_pred)
        ),
        "calibration_by_decile": _calibration(test_frame["label"], test_prob),
        "class_counts": {
            str(key): int(value) for key, value in frame["label"].value_counts().items()
        },
        "thin_history_customers": int((frame["frequency"] == 1).sum()),
        "thin_history_positive_rate": float(
            frame.loc[frame["frequency"] == 1, "label"].mean()
        )
        if (frame["frequency"] == 1).any()
        else None,
        "top_coefficients": top_coefficients,
        "model_version": model_version,
        "training_snapshot_hash": snapshot_hash,
        "generated_at": generated_at,
        "random_seed": RANDOM_SEED,
        "customer_split_overlap": len(overlap),
        "auc_quality_flags": auc_quality_flags,
        "fx_rate_gbp_to_inr": FX_RATE_GBP_TO_INR,
        **metadata,
    }
    bundle = {
        "pipeline": pipeline,
        "features": FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "model_version": model_version,
        "operating_threshold": threshold,
        "training_snapshot_hash": snapshot_hash,
        "generated_at": generated_at,
        "cutoff": metadata["cutoff"],
        "window_days": metadata["window_days"],
        "fx_rate_gbp_to_inr": FX_RATE_GBP_TO_INR,
    }
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(result, indent=2), encoding="utf-8")
    profiles = frame[["customer_id", *FEATURES, "category", "label"]].copy()
    profiles.to_json(CUSTOMERS_PATH, orient="records", indent=2)
    print(json.dumps(result, indent=2))
    print(f"Saved {MODEL_PATH}")
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path)
    parser.add_argument("--cutoff", type=str)
    parser.add_argument("--window-days", type=int, default=WINDOW_DAYS)
    args = parser.parse_args()
    raw = load_retail_frame(args.input)
    cleaned, counters = clean_transactions(raw)
    cutoff = pd.Timestamp(args.cutoff) if args.cutoff else None
    customer_frame, metadata = build_customer_dataset(
        cleaned, cutoff=cutoff, window_days=args.window_days
    )
    metadata["cleaning"] = counters
    metadata["source"] = str(args.input or "UCI Online Retail II")
    if not metadata["temporal_leakage_check"]["max_feature_date_le_cutoff"] or not metadata[
        "temporal_leakage_check"
    ]["min_label_date_gt_cutoff"]:
        raise AssertionError("Temporal leakage check failed")
    train(customer_frame, metadata)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    main()

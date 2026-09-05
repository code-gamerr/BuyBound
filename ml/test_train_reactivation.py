import pandas as pd
import json
from pathlib import Path

import train_reactivation as trainer
from reactivation import predict_reactivation
from train_reactivation import (
    build_customer_dataset,
    clean_transactions,
    train,
)


def _raw_rows():
    return pd.DataFrame(
        [
            ["1", "100", "Widget", 1, "2020-01-01", 10, "c1", "United Kingdom"],
            ["2", "101", "Widget", 1, "2020-02-01", 20, "c1", "United Kingdom"],
            ["3", "102", "Widget", 1, "2020-01-05", 10, "c2", "France"],
            ["4", "103", "Widget", 1, "2020-04-01", 10, "c2", "France"],
            ["C5", "104", "Widget", 1, "2020-01-06", 10, "c3", "France"],
            ["6", "POST", "Postage", 1, "2020-01-07", 10, "c4", "France"],
            ["7", "105", "Widget", -1, "2020-01-08", 10, "c4", "France"],
            ["8", "106", "Widget", 1, "2020-01-09", 10, None, "France"],
            ["9", "107", "Widget", 1, "2020-01-10", -10, "c5", "France"],
        ],
        columns=[
            "Invoice",
            "StockCode",
            "Description",
            "Quantity",
            "InvoiceDate",
            "Price",
            "Customer ID",
            "Country",
        ],
    )


def test_cleaning_excludes_guests_cancellations_nonproducts_and_returns():
    cleaned, counters = clean_transactions(
        _raw_rows().rename(
            columns={
                "Invoice": "invoice",
                "StockCode": "stock_code",
                "Description": "description",
                "Quantity": "quantity",
                "InvoiceDate": "invoice_date",
                "Price": "price",
                "Customer ID": "customer_id",
                "Country": "country",
            }
        )
    )
    assert len(cleaned) == 4
    assert counters["dropped_missing_customer_id"] == 1
    assert counters["dropped_cancelled_invoices"] == 1
    assert counters["dropped_non_product_codes"] == 1
    assert counters["dropped_negative_quantity_or_price"] == 2
    assert set(cleaned["category"]) == {"other"}


def test_customer_features_and_labels_are_temporally_separated():
    raw = _raw_rows().rename(
        columns={
            "Invoice": "invoice",
            "StockCode": "stock_code",
            "Description": "description",
            "Quantity": "quantity",
            "InvoiceDate": "invoice_date",
            "Price": "price",
            "Customer ID": "customer_id",
            "Country": "country",
        }
    )
    cleaned, _ = clean_transactions(raw)
    features, metadata = build_customer_dataset(
        cleaned, cutoff=pd.Timestamp("2020-02-15"), window_days=90
    )
    assert metadata["temporal_leakage_check"]["max_feature_date_le_cutoff"]
    assert metadata["temporal_leakage_check"]["min_label_date_gt_cutoff"]
    assert set(features["label"]) == {0, 1}
    assert features["feature_max_date"].max() <= pd.Timestamp("2020-02-15")
    assert features["label_min_date"].dropna().min() > pd.Timestamp("2020-02-15")


def test_real_model_artifact_reports_reactivation_contract():
    metrics_path = Path(__file__).resolve().parents[1] / "models" / "reactivation_metrics.json"
    metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    assert metrics["task"] == "customer_reactivation"
    assert metrics["temporal_leakage_check"]["max_feature_date_le_cutoff"]
    assert metrics["temporal_leakage_check"]["min_label_date_gt_cutoff"]
    result = predict_reactivation(
        {
            "recency_days": 30,
            "frequency": 3,
            "monetary_total": 15000,
            "avg_order_value": 5000,
            "tenure_days": 180,
            "distinct_products": 4,
            "country": "United Kingdom",
        }
    )
    assert result["available"] is True
    assert 0 <= result["p_repeat_purchase"] <= 1


def test_low_data_training_skips_to_deterministic_fallback(tmp_path, monkeypatch):
    monkeypatch.setattr(trainer, "MODEL_PATH", tmp_path / "model.joblib")
    monkeypatch.setattr(trainer, "METRICS_PATH", tmp_path / "metrics.json")
    frame = pd.DataFrame(
        [
            {
                "customer_id": "c1",
                "recency_days": 2,
                "frequency": 1,
                "monetary_total": 100,
                "avg_order_value": 100,
                "tenure_days": 2,
                "distinct_products": 1,
                "country": "UK",
                "category": "other",
                "label": 0,
            },
            {
                "customer_id": "c2",
                "recency_days": 4,
                "frequency": 2,
                "monetary_total": 200,
                "avg_order_value": 100,
                "tenure_days": 4,
                "distinct_products": 2,
                "country": "UK",
                "category": "other",
                "label": 1,
            },
        ]
    )
    result = train(frame, {"cutoff": "2020-01-01", "window_days": 90})
    assert result["status"] == "skipped"
    assert result["fallback"] == "retention_heuristic"
    assert "Need at least" in result["fallback_reason"]


def test_training_records_customer_disjoint_split(tmp_path, monkeypatch):
    monkeypatch.setattr(trainer, "MODEL_PATH", tmp_path / "model.joblib")
    monkeypatch.setattr(trainer, "METRICS_PATH", tmp_path / "metrics.json")
    monkeypatch.setattr(trainer, "CUSTOMERS_PATH", tmp_path / "customers.json")
    frame = pd.DataFrame(
        [
            {
                "customer_id": f"c{i}",
                "recency_days": i % 30 + 1,
                "frequency": i % 5 + 1,
                "monetary_total": (i % 20 + 1) * 100,
                "avg_order_value": 100,
                "tenure_days": i % 100 + 1,
                "distinct_products": i % 4 + 1,
                "country": "UK" if i % 2 else "France",
                "category": "other",
                "label": i % 2,
            }
            for i in range(1000)
        ]
    )
    result = train(frame, {"cutoff": "2020-01-01", "window_days": 90})
    assert result["status"] == "trained"
    assert result["random_seed"] == 42
    assert result["customer_split_overlap"] == 0


def test_cold_start_uses_retention_fallback():
    result = predict_reactivation(
        {
            "recency_days": 0,
            "frequency": 0,
            "monetary_total": 0,
            "avg_order_value": 0,
            "tenure_days": 0,
            "distinct_products": 0,
            "country": "Unknown",
        }
    )
    assert result["available"] is False
    assert result["fallback_reason"] == "cold-start customer has no purchase history"

import pandas as pd
import pytest
import json
from pathlib import Path

from generate_sample_interactions import FEATURES, generate_dataset
from ingest_user_dataset import normalize_row
from ingest_data_userset import DEFAULT_INPUT, build_interactions
from train_conversion import (
    HIDDEN_FIELDS,
    assert_no_leakage,
    fallback_required,
    load_interactions,
)
from conversion import predict_purchase


def test_generated_pairs_are_reproducible_and_observable_only():
    first, first_attempts = generate_dataset(target_rows=1200)
    second, second_attempts = generate_dataset(target_rows=1200)
    pd.testing.assert_frame_equal(first, second)
    assert first_attempts == second_attempts
    assert list(first.columns) == FEATURES + ["converted"]
    assert not HIDDEN_FIELDS.intersection(first.columns)


def test_leakage_assertion_rejects_hidden_fields():
    frame = pd.DataFrame({feature: [0.0] for feature in FEATURES})
    frame["converted"] = [1]
    frame["price_sensitivity"] = [0.9]
    with pytest.raises(AssertionError):
        assert_no_leakage(frame)


def test_fallback_threshold_is_fail_closed():
    assert fallback_required(999)
    assert not fallback_required(1000)


def test_user_rows_are_normalized_into_training_contract(tmp_path):
    row = {
        "price_gap": "0.2",
        "delivery_gap": "0.1",
        "category_match": "1",
        "attribute_match_score": "1.15",
        "product_review_score": "0.8",
        "buyer_category_affinity": "0.75",
        "discount_applied": "250",
        "purchased": "yes",
    }
    normalized = normalize_row(row)
    assert normalized is not None
    path = tmp_path / "interactions.csv"
    pd.DataFrame([normalized] * 2).to_csv(path, index=False)
    loaded = load_interactions(path)
    assert list(loaded.columns) == FEATURES + ["converted"]
    assert int(loaded["converted"].sum()) == 2


def test_data_userset_converter_uses_purchase_outcome_only():
    rows, raw_count = build_interactions(DEFAULT_INPUT)
    assert raw_count >= len(rows) >= 1_000
    assert set(rows[0]) == set(FEATURES + ["converted"])
    assert {row["converted"] for row in rows}.issubset({0, 1})


def test_inference_falls_back_when_observable_features_are_missing():
    result = predict_purchase({"price_gap": 0.1})
    assert result["available"] is False
    assert result["fallback"] == "elasticity"


def test_inference_falls_back_for_unseen_category():
    result = predict_purchase(
        {
            "category": "new_category",
            "price_gap": 0.1,
            "delivery_gap": 0.1,
            "category_match": 1,
            "attribute_match_score": 1,
            "product_review_score": 0.8,
            "buyer_category_affinity": 0.5,
            "discount_applied": 100,
        }
    )
    assert result["available"] is False
    assert result["fallback"] == "elasticity"


def test_trained_metrics_contract_is_present():
    metrics_path = Path(__file__).resolve().parents[1] / "models" / "metrics.json"
    metrics = json.loads(metrics_path.read_text(encoding="utf-8"))
    required = {
        "train_auc_roc",
        "test_auc_roc",
        "train_log_loss",
        "test_log_loss",
        "precision_at_operating_threshold",
        "recall_at_operating_threshold",
        "calibration_by_decile",
        "model_version",
    }
    assert required.issubset(metrics)
    assert 0 <= metrics["test_auc_roc"] <= 1
    assert len(metrics["calibration_by_decile"]) == 10

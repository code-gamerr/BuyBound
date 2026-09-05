"""Convert data/userset/Ecommerce.csv into the eligible propensity contract.

Only pre-purchase/session fields are mapped. The discount recommendation label
in ecommerce_session_dataset_10k.csv is intentionally not used as a target.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from ingest_user_dataset import write_interactions

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUT = ROOT / "data" / "userset" / "Ecommerce.csv"


def build_interactions(path: Path) -> tuple[list[dict], int]:
    frame = pd.read_csv(path)
    required = {
        "customer_id",
        "visit_date",
        "product_category",
        "unit_price",
        "discount_percent",
        "added_to_cart",
        "pages_viewed",
        "time_on_site_sec",
        "purchased",
    }
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError(f"Missing userset columns: {sorted(missing)}")

    frame = frame.copy()
    frame["_row"] = np.arange(len(frame))
    frame["_visit_dt"] = pd.to_datetime(
        frame["visit_date"], dayfirst=True, errors="coerce"
    )
    frame = frame.sort_values(
        ["customer_id", "_visit_dt", "_row"], kind="stable"
    )
    price = pd.to_numeric(frame["unit_price"], errors="coerce")
    category = frame["product_category"].astype(str)
    category_p95 = price.groupby(category).transform(
        lambda values: values.quantile(0.95)
    )
    category_p95 = category_p95.replace(0, np.nan).fillna(price.median())

    previous_total = frame.groupby("customer_id", sort=False).cumcount()
    previous_category = (
        frame.assign(_one=1)
        .groupby(["customer_id", category], sort=False)["_one"]
        .cumcount()
    )
    affinity = np.where(
        previous_total > 0,
        previous_category / previous_total.clip(lower=1),
        0.5,
    )
    discount_amount = (
        price * pd.to_numeric(frame["discount_percent"], errors="coerce") / 100
    )
    pages = pd.to_numeric(frame["pages_viewed"], errors="coerce").fillna(0)
    time_on_site = pd.to_numeric(
        frame["time_on_site_sec"], errors="coerce"
    ).fillna(0)
    added_to_cart = pd.to_numeric(
        frame["added_to_cart"], errors="coerce"
    ).fillna(0)
    purchased = pd.to_numeric(frame["purchased"], errors="coerce")

    valid = (
        price.notna()
        & price.ge(0)
        & discount_amount.notna()
        & purchased.isin([0, 1])
        & np.isfinite(category_p95)
    )
    eligible = pd.DataFrame(
        {
            "price_gap": (1 - price / category_p95).clip(-1, 1),
            # Ecommerce.csv has no delivery SLA/deadline; neutral is explicit.
            "delivery_gap": 0.0,
            "category_match": 1.0,
            "attribute_match_score": (
                1
                + added_to_cart.clip(0, 1) * 0.1
                + (pages.clip(0, 10) / 10) * 0.1
            ).clip(0, 1.5),
            # No product-level review field exists in this dataset.
            "product_review_score": 0.5,
            "buyer_category_affinity": np.asarray(affinity, dtype=float).clip(0, 1),
            "discount_applied": discount_amount.clip(lower=0),
            "converted": purchased.astype("Int64"),
        },
        index=frame.index,
    )
    eligible = eligible.loc[valid].replace([np.inf, -np.inf], np.nan).dropna()
    eligible["converted"] = eligible["converted"].astype(int)
    return eligible.to_dict(orient="records"), len(frame)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    args = parser.parse_args()
    path = args.input if args.input.is_absolute() else ROOT / args.input
    if not path.exists():
        raise SystemExit(f"Missing user dataset: {path}")
    rows, raw_count = build_interactions(path)
    write_interactions(
        rows,
        source=f"data/userset/{path.name}",
        raw_evaluation_attempts=raw_count,
    )


if __name__ == "__main__":
    main()

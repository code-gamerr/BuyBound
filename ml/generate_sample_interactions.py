"""Generate deterministic eligible buyer/product propensity examples."""

from __future__ import annotations

import json
import math
import random
from pathlib import Path
from typing import Any

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / "data" / "catalog.json"
OUT_PATH = ROOT / "data" / "interactions.csv"
META_PATH = ROOT / "data" / "interactions_meta.json"
SEED = 42
FEATURES = [
    "price_gap",
    "delivery_gap",
    "category_match",
    "attribute_match_score",
    "product_review_score",
    "buyer_category_affinity",
    "discount_applied",
]
CATEGORIES = ("running_shoes", "laptop", "gift")
CATEGORY_MAP = {
    "sports": "running_shoes",
    "electronics": "laptop",
    "fashion": "gift",
    "beauty": "gift",
    "home": "gift",
}


def normalized_category(product: dict[str, Any]) -> str:
    raw = str(product.get("category") or "gift").strip().lower()
    return CATEGORY_MAP.get(raw, raw if raw in CATEGORIES else "gift")


def eligible(product: dict[str, Any], intent: dict[str, Any]) -> bool:
    category = normalized_category(product)
    if category != intent["category"]:
        return False
    if float(product.get("price") or 0) > intent["max_price"]:
        return False
    if intent.get("color") and product.get("color") not in (
        intent["color"],
        "multi",
    ):
        return False
    if intent.get("size") and str(product.get("size") or "") != intent["size"]:
        return False
    if int(product.get("inventory") or 0) <= 0:
        return False
    delivery = product.get("delivery_days")
    return delivery is not None and int(delivery) <= intent["max_delivery_days"]


def _sigmoid(value: float) -> float:
    return 1 / (1 + math.exp(-max(-30, min(30, value))))


def generate_dataset(
    target_rows: int = 10_000, seed: int = SEED
) -> tuple[pd.DataFrame, int]:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))["products"]
    if not catalog:
        raise RuntimeError("Catalog is empty")
    rng = random.Random(seed)
    rows: list[dict[str, float | int]] = []
    attempts = 0

    while len(rows) < target_rows:
        attempts += 1
        product = rng.choice(catalog)
        product_category = normalized_category(product)
        category = product_category if rng.random() < 0.82 else rng.choice(CATEGORIES)
        price = float(product.get("price") or 0)
        max_price = price * rng.uniform(0.92, 1.35)
        color = (
            str(product.get("color"))
            if rng.random() < 0.72 and product.get("color") not in (None, "multi")
            else None
        )
        size = (
            str(product.get("size"))
            if rng.random() < 0.72 and product.get("size") is not None
            else None
        )
        delivery = int(product.get("delivery_days") or 3)
        intent = {
            "category": category,
            "max_price": max_price,
            "color": color,
            "size": size,
            "max_delivery_days": delivery + rng.randint(0, 2),
        }
        if not eligible(product, intent):
            continue

        discount = float(rng.choice([0, 0, 0, 100, 250, 350, 500]))
        actual_delivery = float(product.get("delivery_days") or 3)
        attribute_match = 1.0
        if color is not None:
            attribute_match += 0.15
        if size is not None:
            attribute_match += 0.15
        affinity = 0.75 if category == product_category else 0.35
        price_gap = (max_price - price) / max(max_price, 1)
        delivery_gap = (
            intent["max_delivery_days"] - actual_delivery
        ) / max(intent["max_delivery_days"], 1)

        # Hidden buyer attributes affect only label generation. They are never
        # placed in the training row, which makes leakage testable.
        price_sensitivity = rng.uniform(0.2, 1.0)
        review_sensitivity = rng.uniform(0.2, 1.0)
        impulsiveness = rng.uniform(0.1, 0.9)
        logit = (
            -0.9
            + 2.4 * price_gap
            + 0.8 * delivery_gap
            + 0.55 * attribute_match
            + 1.1 * (float(product.get("ai_score") or 50) / 100) * review_sensitivity
            + 0.9 * affinity
            + 0.002 * discount * price_sensitivity
            + 0.6 * impulsiveness
            + rng.gauss(0, 0.45)
        )
        rows.append(
            {
                "price_gap": price_gap,
                "delivery_gap": delivery_gap,
                "category_match": int(category == product_category),
                "attribute_match_score": attribute_match,
                "product_review_score": float(product.get("ai_score") or 50) / 100,
                "buyer_category_affinity": affinity,
                "discount_applied": discount,
                "converted": int(rng.random() < _sigmoid(logit)),
            }
        )

    return pd.DataFrame(rows, columns=FEATURES + ["converted"]), attempts


def main() -> None:
    df, attempts = generate_dataset()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT_PATH, index=False)
    META_PATH.write_text(
        json.dumps(
            {
                "source": "buyer_simulator_catalog",
                "rows": len(df),
                "eligible_rows": len(df),
                "raw_evaluation_attempts": attempts,
                "rejected_pairs": max(0, attempts - len(df)),
                "converted_rate": round(float(df["converted"].mean()), 4),
                "seed": SEED,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(
        json.dumps(
            {
                "rows": len(df),
                "eligible_pairs": len(df),
                "generation_attempts": attempts,
                "seed": SEED,
                "output": str(OUT_PATH.relative_to(ROOT)),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()

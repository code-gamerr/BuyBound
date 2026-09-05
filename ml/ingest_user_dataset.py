"""Ingest user-provided eligible buyer/product propensity CSVs.

The old ecommerce session schema is intentionally rejected: it does not
contain the post-eligibility observable feature contract.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "data"
OUT_CSV = OUT_DIR / "interactions.csv"
OUT_META = OUT_DIR / "interactions_meta.json"
DATASETS = OUT_DIR / "datasets"

PURCHASE_ALIASES = ("purchased", "purchase", "bought", "is_purchase", "converted", "Purchase")
FEATURE_ALIASES = {
    "price_gap": ("price_gap",),
    "delivery_gap": ("delivery_gap",),
    "category_match": ("category_match",),
    "attribute_match_score": ("attribute_match_score",),
    "product_review_score": ("product_review_score",),
    "buyer_category_affinity": ("buyer_category_affinity",),
    "discount_applied": ("discount_applied", "discount"),
}


def _pick(row: dict, aliases: tuple[str, ...], default=None):
    for a in aliases:
        if a in row and row[a] not in (None, ""):
            return row[a]
    lower = {k.lower(): v for k, v in row.items()}
    for a in aliases:
        if a.lower() in lower and lower[a.lower()] not in (None, ""):
            return lower[a.lower()]
    return default


def _truthy(val) -> int:
    if val is None:
        return 0
    s = str(val).strip().lower()
    if s in ("1", "true", "yes", "y", "purchased", "bought"):
        return 1
    if s in ("0", "false", "no", "n", "abandoned", "abandon"):
        return 0
    try:
        return 1 if float(s) >= 0.5 else 0
    except ValueError:
        return 0


def normalize_row(row: dict) -> dict | None:
    purchased = _pick(row, PURCHASE_ALIASES)
    if purchased is None:
        return None
    if _pick(row, ("should_receive_discount",)) is not None:
        return None
    values: dict[str, float] = {}
    for feature, aliases in FEATURE_ALIASES.items():
        value = _pick(row, aliases)
        if value is None:
            return None
        try:
            values[feature] = float(value)
        except (TypeError, ValueError):
            return None
    try:
        converted = _truthy(purchased)
    except (TypeError, ValueError):
        return None
    values["converted"] = converted
    return values


def ingest_csv(path: Path) -> list[dict]:
    rows: list[dict] = []
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            norm = normalize_row(row)
            if norm:
                rows.append(norm)
    return rows


def write_interactions(
    rows: list[dict],
    source: str,
    raw_evaluation_attempts: int | None = None,
    model_categories: list[str] | None = None,
) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        *FEATURE_ALIASES.keys(),
        "converted",
    ]
    with OUT_CSV.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    meta = {
        "source": source,
        "rows": len(rows),
        "eligible_rows": len(rows),
        "raw_evaluation_attempts": raw_evaluation_attempts or len(rows),
        "rejected_pairs": max(
            0, (raw_evaluation_attempts or len(rows)) - len(rows)
        ),
        "purchase_rate": round(sum(r["converted"] for r in rows) / max(1, len(rows)), 4),
        "path": str(OUT_CSV.relative_to(ROOT)),
    }
    if model_categories:
        meta["model_categories"] = model_categories
    OUT_META.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Wrote {len(rows)} interactions -> {OUT_CSV}")
    print(json.dumps(meta, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest interaction CSVs for conversion training")
    parser.add_argument("paths", nargs="*", help="CSV paths (default: data/datasets/*session*.csv or *interaction*.csv)")
    parser.add_argument(
        "--fallback-synthetic",
        action="store_true",
        help="Generate explicit synthetic fallback when no valid user rows exist",
    )
    args = parser.parse_args()

    paths = [Path(p) for p in args.paths]
    if not paths:
        DATASETS.mkdir(parents=True, exist_ok=True)
        paths = sorted(
            list(DATASETS.glob("*interaction*.csv"))
            + list(DATASETS.glob("*session*.csv"))
            + list(DATASETS.glob("*behavior*.csv"))
        )
        if not paths:
            raise SystemExit(
                "No CSV found. Place files in data/datasets/ or pass paths.\n"
                "Run: python ml/generate_sample_interactions.py  # demo labels"
            )

    all_rows: list[dict] = []
    sources: list[str] = []
    raw_attempts = 0
    for path in paths:
        if not path.is_absolute():
            path = (ROOT / path).resolve()
        if not path.exists():
            print(f"Skip missing {path}", file=sys.stderr)
            continue
        rows = ingest_csv(path)
        with path.open(encoding="utf-8-sig", newline="") as raw_file:
            raw_attempts += max(0, sum(1 for _ in raw_file) - 1)
        print(f"Ingested {len(rows)} rows from {path.name}")
        all_rows.extend(rows)
        sources.append(path.name)

    if not all_rows:
        if args.fallback_synthetic:
            from generate_sample_interactions import generate_dataset

            frame, attempts = generate_dataset(target_rows=10_000)
            fallback_rows = frame.to_dict(orient="records")
            write_interactions(
                fallback_rows,
                source=f"synthetic_fallback_after_user_ingest;attempts={attempts}",
                raw_evaluation_attempts=attempts,
                model_categories=["running_shoes", "laptop", "gift"],
            )
            return
        raise SystemExit("No valid interaction rows after normalize.")

    write_interactions(
        all_rows,
        source="+".join(sources),
        raw_evaluation_attempts=raw_attempts,
    )


if __name__ == "__main__":
    main()

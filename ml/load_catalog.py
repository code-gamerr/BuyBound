"""Load catalog from JSON or CSV — Phase 1 source of truth (not hand seed)."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "catalog.json"
DATASETS = ROOT / "data" / "datasets"


def _row_to_product(row: dict, idx: int) -> dict:
    category = (row.get("category") or row.get("Category") or "electronics").strip()
    name = (row.get("name") or row.get("product_name") or row.get("title") or f"Product {idx}").strip()
    brand = (row.get("brand") or row.get("Brand") or "Generic").strip()
    color = (row.get("color") or row.get("Color") or "multi").strip().lower()
    size = row.get("size") or row.get("Size") or None
    if size is not None:
        size = str(size).strip() or None
    price = float(row.get("price") or row.get("Selling_Price") or row.get("selling_price") or 999)
    competitor = row.get("competitor_price") or row.get("Cost_Price")
    competitor_price = float(competitor) if competitor not in (None, "") else None
    inventory = int(float(row.get("inventory") or row.get("Stock_Quantity") or row.get("stock") or 10))
    delivery_raw = row.get("delivery_days")
    if delivery_raw in (None, "", "null", "None"):
        delivery_days = None if "delivery_days" in row else 3
    else:
        delivery_days = int(float(delivery_raw))

    attrs = {}
    for key in ("material", "cushioning", "ram_gb", "storage_gb", "cpu", "battery_hours", "use_case", "recipient", "occasion"):
        if row.get(key) not in (None, ""):
            val = row[key]
            if key in ("ram_gb", "storage_gb", "battery_hours"):
                try:
                    val = int(float(val))
                except ValueError:
                    pass
            attrs[key] = val

    pid = str(row.get("id") or row.get("Product_ID") or row.get("product_id") or f"sku-csv-{idx:04d}")
    search_text = " ".join(
        [
            name,
            category,
            brand,
            color,
            size or "",
            " ".join(f"{k} {v}" for k, v in attrs.items()),
        ]
    ).strip()

    rating = row.get("ai_score") or row.get("Product_Rating") or row.get("rating")
    try:
        rating_f = float(rating) if rating not in (None, "") else 55.0
    except ValueError:
        rating_f = 55.0
    ai_score = int(rating_f * 20) if rating_f <= 5 else int(rating_f)
    ai_score = max(1, min(99, ai_score))

    return {
        "id": pid,
        "name": name,
        "category": category,
        "brand": brand,
        "color": color,
        "size": size,
        "price": int(price),
        "competitor_price": int(competitor_price) if competitor_price is not None else None,
        "inventory": inventory,
        "delivery_days": delivery_days,
        "attributes": attrs,
        "tags": [category, brand.lower(), color],
        "ai_score": ai_score,
        "image_hint": f"{category} {color}",
        "search_text": search_text,
    }


def load_csv(path: Path) -> list[dict]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        return [_row_to_product(row, i + 1) for i, row in enumerate(reader)]


def write_catalog(products: list[dict], source: str, note: str = "") -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "source": source,
        "note": note or "Catalog loaded for Phase-1 pretrained retrieval.",
        "count": len(products),
        "products": products,
    }
    OUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {len(products)} products -> {OUT} (source={source})")


def main(argv: list[str] | None = None) -> None:
    argv = argv or sys.argv[1:]
    if not argv:
        # Prefer user CSV in datasets/, else generate
        candidates = sorted(DATASETS.glob("*.csv")) if DATASETS.exists() else []
        catalog_csvs = [p for p in candidates if "interaction" not in p.name.lower() and "session" not in p.name.lower()]
        if catalog_csvs:
            path = catalog_csvs[0]
            products = load_csv(path)
            write_catalog(products, source=f"csv:{path.name}", note=f"Loaded from {path}")
            return
        from generate_catalog import main as gen

        gen()
        return

    path = Path(argv[0])
    if not path.is_absolute():
        path = (ROOT / path).resolve()
    if path.suffix.lower() == ".json":
        data = json.loads(path.read_text(encoding="utf-8"))
        products = data["products"] if isinstance(data, dict) else data
        write_catalog(products, source=f"json:{path.name}")
    else:
        products = load_csv(path)
        write_catalog(products, source=f"csv:{path.name}", note=f"Loaded from {path}")


if __name__ == "__main__":
    main()

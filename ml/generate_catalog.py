"""Generate a realistic India-oriented merchant catalog (not hand-tuned 10 SKUs)."""

from __future__ import annotations

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "catalog.json"

CATEGORIES = {
    "running_shoes": {
        "brands": ["StridePro", "AeroPace", "CloudStep", "NimbusRun", "FleetFoot"],
        "colors": ["black", "navy", "white", "grey", "red"],
        "sizes": ["7", "8", "9", "10", "11"],
        "price": (1999, 7999),
        "attrs": ["material", "cushioning", "waterproof"],
    },
    "laptop": {
        "brands": ["CodeBook", "ThinAir", "PixelForge", "NovaTech", "ByteWorks"],
        "colors": ["space-gray", "silver", "black"],
        "sizes": [None],
        "price": (34999, 119999),
        "attrs": ["ram_gb", "storage_gb", "cpu", "battery_hours", "use_case"],
    },
    "gift": {
        "brands": ["Heritage", "CraftLine", "AuraHome", "GiftBox Co"],
        "colors": ["brown", "tan", "blue", "gold"],
        "sizes": [None],
        "price": (499, 7999),
        "attrs": ["recipient", "occasion", "gift_wrap"],
    },
    "accessory": {
        "brands": ["StridePro", "CareKit", "PackLite"],
        "colors": ["black", "multi", "white"],
        "sizes": [None],
        "price": (199, 1999),
        "attrs": ["complementary_to"],
    },
    "electronics": {
        "brands": ["SoundWave", "VoltEdge", "GlowTech"],
        "colors": ["black", "white", "blue"],
        "sizes": [None],
        "price": (999, 24999),
        "attrs": ["battery_hours", "wireless"],
    },
}


def _product(i: int, category: str, rng: random.Random) -> dict:
    meta = CATEGORIES[category]
    brand = rng.choice(meta["brands"])
    color = rng.choice(meta["colors"])
    size = rng.choice(meta["sizes"])
    lo, hi = meta["price"]
    price = rng.randint(lo, hi)
    # Intentionally leave gaps so diagnoser/optimizer have work
    delivery = rng.choice([1, 2, 3, 5, None, None])
    inventory = rng.choice([0, 0, 3, 8, 12, 25, 40])
    competitor = int(price * rng.uniform(0.92, 1.08))

    attrs: dict = {}
    if category == "running_shoes":
        attrs = {
            "material": rng.choice(["mesh", "knit", "leather"]),
            "cushioning": rng.choice(["low", "medium", "high"]),
        }
        if rng.random() > 0.35:
            attrs["waterproof"] = rng.choice([True, False])
        name = f"{brand} {color.title()} Runner {size}"
    elif category == "laptop":
        attrs = {
            "ram_gb": rng.choice([8, 16, 32]),
            "storage_gb": rng.choice([256, 512, 1024]),
            "cpu": rng.choice(["Ryzen 5", "Ryzen 7", "Intel i5", "Intel i7"]),
        }
        if rng.random() > 0.4:
            attrs["battery_hours"] = rng.choice([8, 10, 12, 14])
            attrs["use_case"] = rng.choice(["programming", "office", "creative"])
        name = f"{brand} {attrs['cpu']} {attrs['ram_gb']}GB"
    elif category == "gift":
        attrs = {
            "recipient": rng.choice(["father", "mother", "friend", "partner"]),
            "occasion": rng.choice(["birthday", "anniversary", "festival"]),
        }
        if rng.random() > 0.3:
            attrs["gift_wrap"] = True
        name = f"{brand} {color.title()} Gift Set"
    elif category == "accessory":
        attrs = {"complementary_to": rng.choice(["running_shoes", "laptop"])}
        name = f"{brand} Essentials Pack"
    else:
        attrs = {"wireless": rng.choice([True, False])}
        if rng.random() > 0.4:
            attrs["battery_hours"] = rng.choice([6, 12, 24])
        name = f"{brand} {category.title()} {color.title()}"

    return {
        "id": f"sku-{category[:3]}-{i:04d}",
        "name": name,
        "category": category,
        "brand": brand,
        "color": color,
        "size": size,
        "price": price,
        "competitor_price": competitor,
        "inventory": inventory,
        "delivery_days": delivery,
        "attributes": attrs,
        "tags": [category, brand.lower(), color],
        "ai_score": rng.randint(35, 88),
        "image_hint": f"{category} {color}",
        "search_text": " ".join(
            [
                name,
                category,
                brand,
                color,
                size or "",
                " ".join(f"{k} {v}" for k, v in attrs.items()),
            ]
        ).strip(),
    }


def main(n: int = 180, seed: int = 42) -> None:
    rng = random.Random(seed)
    cats = list(CATEGORIES.keys())
    products = []
    for i in range(n):
        cat = cats[i % len(cats)]
        # overweight running_shoes / laptop for demo intents
        if i % 5 == 0:
            cat = "running_shoes"
        if i % 7 == 0:
            cat = "laptop"
        products.append(_product(i + 1, cat, rng))

    payload = {
        "source": "generated_india_commerce_v1",
        "note": "Starter catalog for Phase-1 pretrained retrieval. Replace/merge with your datasets in Phase-2.",
        "count": len(products),
        "products": products,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {len(products)} products -> {OUT}")


if __name__ == "__main__":
    main()

import type { BuyerIntent, MerchantState, Product } from "./types";

export function createSeedMerchant(): MerchantState {
  const products: Product[] = [
    {
      id: "sku-run-black-a",
      name: "StridePro Runner Black",
      category: "running_shoes",
      brand: "StridePro",
      color: "black",
      size: "9",
      price: 3799,
      competitor_price: 3699,
      inventory: 24,
      delivery_days: 3,
      attributes: {
        material: "mesh",
        waterproof: false,
        cushioning: "medium",
      },
      tags: ["running", "sports", "black"],
      ai_score: 62,
      image_hint: "black running shoe",
    },
    {
      id: "sku-run-black-b",
      name: "StridePro Runner Black Express",
      category: "running_shoes",
      brand: "StridePro",
      color: "black",
      size: "9",
      price: 3899,
      competitor_price: 3999,
      inventory: 11,
      delivery_days: 1,
      attributes: {
        material: "mesh",
        waterproof: false,
        cushioning: "high",
        delivery_sla: "tomorrow",
      },
      tags: ["running", "sports", "black", "express"],
      ai_score: 78,
      image_hint: "black express running shoe",
    },
    {
      id: "sku-run-navy",
      name: "AeroPace Navy",
      category: "running_shoes",
      brand: "AeroPace",
      color: "navy",
      size: "9",
      price: 2999,
      competitor_price: 2899,
      inventory: 8,
      delivery_days: null, // intentional: delivery info missing
      attributes: {
        material: "knit",
      },
      tags: ["running", "navy"],
      ai_score: 41,
      image_hint: "navy running shoe",
    },
    {
      id: "sku-run-white",
      name: "CloudStep White",
      category: "running_shoes",
      brand: "CloudStep",
      color: "white",
      size: "8",
      price: 3499,
      competitor_price: 3400,
      inventory: 0,
      delivery_days: 2,
      attributes: {
        material: "mesh",
        size_chart: true,
      },
      tags: ["running", "white"],
      ai_score: 55,
      image_hint: "white running shoe",
    },
    {
      id: "sku-laptop-dev",
      name: "CodeBook 14 Dev Edition",
      category: "laptop",
      brand: "CodeBook",
      color: "space-gray",
      price: 64999,
      competitor_price: 62999,
      inventory: 5,
      delivery_days: 4,
      attributes: {
        ram_gb: 16,
        storage_gb: 512,
        cpu: "Ryzen 7",
        // missing: gpu, battery_hours intentionally for diagnoser
      },
      tags: ["laptop", "programming", "dev"],
      ai_score: 58,
      image_hint: "developer laptop",
    },
    {
      id: "sku-laptop-ultrabook",
      name: "ThinAir Ultrabook 13",
      category: "laptop",
      brand: "ThinAir",
      color: "silver",
      price: 69999,
      competitor_price: 71999,
      inventory: 3,
      delivery_days: 2,
      attributes: {
        ram_gb: 16,
        storage_gb: 512,
        cpu: "Intel i7",
        gpu: "integrated",
        battery_hours: 12,
        use_case: "programming",
      },
      tags: ["laptop", "ultrabook", "programming"],
      ai_score: 81,
      image_hint: "ultrabook",
    },
    {
      id: "sku-gift-watch",
      name: "Heritage Analog Watch",
      category: "gift",
      brand: "Heritage",
      color: "brown",
      price: 4499,
      competitor_price: 4599,
      inventory: 15,
      delivery_days: 2,
      attributes: {
        recipient: "father",
        occasion: "birthday",
        gift_wrap: true,
      },
      tags: ["gift", "watch", "father"],
      ai_score: 74,
      image_hint: "analog watch gift",
    },
    {
      id: "sku-gift-wallet",
      name: "Leather Folio Wallet",
      category: "gift",
      brand: "CraftLine",
      color: "tan",
      price: 2499,
      competitor_price: 2299,
      inventory: 20,
      delivery_days: null,
      attributes: {
        recipient: "father",
        occasion: "birthday",
      },
      tags: ["gift", "wallet"],
      ai_score: 48,
      image_hint: "leather wallet",
    },
    {
      id: "sku-socks-pack",
      name: "Performance Socks 3-Pack",
      category: "accessory",
      brand: "StridePro",
      color: "black",
      price: 599,
      inventory: 100,
      delivery_days: 1,
      attributes: { complementary_to: "running_shoes" },
      tags: ["socks", "upsell", "running"],
      ai_score: 70,
      image_hint: "socks pack",
    },
    {
      id: "sku-shoe-care",
      name: "Runner Care Kit",
      category: "accessory",
      brand: "StridePro",
      color: "multi",
      price: 399,
      inventory: 40,
      delivery_days: 1,
      attributes: { complementary_to: "running_shoes" },
      tags: ["care", "upsell", "running"],
      ai_score: 66,
      image_hint: "shoe care kit",
    },
  ];

  // Deterministic demo catalog: imported merchant data is retained separately,
  // but these realistic SKUs guarantee the demo intent taxonomy has inventory.
  for (let i = 1; i <= 18; i += 1) {
    const color = ["black", "navy", "white"][i % 3];
    const size = String(7 + (i % 5));
    products.push({
      id: `sku-demo-run-${String(i).padStart(2, "0")}`,
      name: `StridePro ${color[0].toUpperCase()}${color.slice(1)} Runner ${size}`,
      category: "running_shoes",
      brand: ["StridePro", "AeroPace", "FleetFoot"][i % 3],
      color,
      size,
      price: 2499 + (i % 7) * 180,
      competitor_price: 2599 + (i % 6) * 170,
      inventory: 5 + (i % 8),
      delivery_days: 1 + (i % 3),
      attributes: {
        material: i % 2 ? "mesh" : "knit",
        cushioning: i % 3 ? "medium" : "high",
        waterproof: i % 4 === 0,
      },
      tags: ["running", "sports", color],
      ai_score: 62 + (i % 24),
      image_hint: `${color} running shoe`,
    });
  }

  for (let i = 1; i <= 12; i += 1) {
    products.push({
      id: `sku-demo-laptop-${String(i).padStart(2, "0")}`,
      name: `CodeBook ${i % 2 ? "Pro" : "Air"} ${i % 3 ? "14" : "15"}`,
      category: "laptop",
      brand: i % 2 ? "CodeBook" : "ThinAir",
      color: i % 2 ? "space-gray" : "silver",
      price: 49999 + (i % 6) * 3500,
      competitor_price: 50999 + (i % 5) * 3200,
      inventory: 3 + (i % 5),
      delivery_days: 2 + (i % 3),
      attributes: {
        ram_gb: i % 3 ? 16 : 32,
        storage_gb: i % 2 ? 512 : 1024,
        cpu: i % 2 ? "Ryzen 7" : "Intel i7",
        battery_hours: 9 + (i % 5),
        use_case: "programming",
      },
      tags: ["laptop", "programming", "dev"],
      ai_score: 66 + (i % 22),
      image_hint: "developer laptop",
    });
  }

  for (let i = 1; i <= 12; i += 1) {
    products.push({
      id: `sku-demo-gift-${String(i).padStart(2, "0")}`,
      name: `Heritage ${i % 2 ? "Classic Watch" : "Leather Gift Set"}`,
      category: "gift",
      brand: i % 2 ? "Heritage" : "CraftLine",
      color: i % 2 ? "brown" : "tan",
      price: 1499 + (i % 8) * 350,
      competitor_price: 1599 + (i % 7) * 330,
      inventory: 6 + (i % 10),
      delivery_days: 1 + (i % 3),
      attributes: {
        recipient: "father",
        occasion: "birthday",
        gift_wrap: i % 3 !== 0,
      },
      tags: ["gift", "father", "birthday"],
      ai_score: 64 + (i % 25),
      image_hint: "birthday gift for father",
    });
  }

  return {
    merchant_id: "merch_stridehub",
    name: "StrideHub Sports",
    category: "sports_electronics_gifts",
    ai_commerce_score: 52,
    campaign_spend: 0,
    policy: {
      max_discount: 500,
      max_order_value: 15000,
      max_campaign_budget: 10000,
      requires_user_confirmation: true,
      allowed_actions: [
        "offer_discount",
        "add_bundle",
        "fix_attributes",
        "prefer_variant",
        "retry_payment",
        "create_order",
      ],
      approval_required_above: 300,
      max_payment_retries: 2,
      version: "policy-v1",
    },
    products,
    bundles: [],
    offers: [],
    customers: [
      {
        customer_id: "cust_demo_001",
        recency_days: 18,
        frequency: 6,
        monetary_total: 42000,
        avg_order_value: 7000,
        tenure_days: 420,
        distinct_products: 9,
        country: "United Kingdom",
      },
      {
        customer_id: "cust_demo_002",
        recency_days: 74,
        frequency: 2,
        monetary_total: 6200,
        avg_order_value: 3100,
        tenure_days: 160,
        distinct_products: 2,
        country: "United Kingdom",
      },
      {
        customer_id: "cust_demo_003",
        recency_days: 121,
        frequency: 1,
        monetary_total: 2400,
        avg_order_value: 2400,
        tenure_days: 30,
        distinct_products: 1,
        country: "United Kingdom",
      },
    ],
    simulations: [],
    optimizations: [],
    orders: [],
    mandates: [],
    audit: [],
    experiment_run_id: undefined,
    experiment_intents: [],
    processed_webhook_events: [],
    payment_attempts: [],
    pending_webhooks: [],
    ucp_carts: [],
    catalog_updated_at: "2026-08-01T00:00:00.000Z",
    catalog_fixed: false,
    demo_phase: "idle",
  };
}

export const DEMO_INTENTS: Omit<BuyerIntent, "id">[] = [
  {
    query: "Find black running shoes under ₹4,000, size 9, deliverable tomorrow.",
    category: "running_shoes",
    color: "black",
    size: "9",
    max_price: 4000,
    max_delivery_days: 1,
  },
  {
    query: "Find black running shoes under ₹3,000, size 9, available tomorrow.",
    category: "running_shoes",
    color: "black",
    size: "9",
    max_price: 3000,
    max_delivery_days: 1,
  },
  {
    query: "I need a laptop under ₹70,000 for programming.",
    category: "laptop",
    max_price: 70000,
    use_case: "programming",
  },
  {
    query: "Find a birthday gift for my father under ₹5,000.",
    category: "gift",
    max_price: 5000,
    gift: true,
  },
  {
    query: "Navy running shoes size 9 under ₹3500 with fast delivery",
    category: "running_shoes",
    color: "navy",
    size: "9",
    max_price: 3500,
    max_delivery_days: 2,
  },
  {
    query: "White running shoes size 8 under 4000",
    category: "running_shoes",
    color: "white",
    size: "8",
    max_price: 4000,
  },
  {
    query: "Developer laptop 16GB RAM under 65000 deliverable in 3 days",
    category: "laptop",
    max_price: 65000,
    max_delivery_days: 3,
    use_case: "programming",
  },
  {
    query: "Gift watch for father birthday under 5000",
    category: "gift",
    max_price: 5000,
    gift: true,
  },
];

export function generateSyntheticIntents(count: number, seed = 42): BuyerIntent[] {
  const intents: BuyerIntent[] = [];
  const templates = DEMO_INTENTS;

  for (let i = 0; i < count; i++) {
    const base = templates[i % templates.length];
    const jitter = i % 7;
    intents.push({
      id: `intent-${seed}-${String(i).padStart(5, "0")}`,
      ...base,
      query: base.query,
      max_price: base.max_price
        ? base.max_price + (jitter - 3) * 100
        : undefined,
      max_delivery_days: base.max_delivery_days
        ? Math.max(1, (base.max_delivery_days ?? 2) + (jitter % 2))
        : base.max_delivery_days,
    });
  }

  return intents;
}

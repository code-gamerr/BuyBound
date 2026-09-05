import { createSeedMerchant, DEMO_INTENTS } from "./seed";
import { loadCatalogFile, productsFromCatalog } from "./catalog";
import type { MerchantState } from "./types";

/** Bootstrap merchant from data/catalog.json when present; else legacy seed. */
export async function bootstrapMerchant(): Promise<MerchantState> {
  const catalog = await loadCatalogFile();
  if (!catalog || catalog.products.length === 0) {
    return createSeedMerchant();
  }

  const base = createSeedMerchant();
  const imported = productsFromCatalog(catalog);
  const demoIds = new Set(base.products.map((p) => p.id));
  const products = [
    ...base.products,
    ...imported.filter((product) => !demoIds.has(product.id)),
  ];

  return {
    ...base,
    name: "StrideHub Commerce (catalog)",
    category: "multi_category",
    products,
    ai_commerce_score: 48,
    catalog_fixed: false,
    demo_phase: "idle",
    offers: [],
    bundles: [],
    simulations: [],
    optimizations: [],
    orders: [],
    mandates: [],
    audit: [],
    campaign_spend: 0,
  };
}

export { DEMO_INTENTS };

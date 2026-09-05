import type { MerchantState, Product } from "./types";

/** Merchant knowledge graph helpers — source of truth for AI buyers. */
export function listCatalog(state: MerchantState): Product[] {
  return state.products;
}

export function getProduct(state: MerchantState, id: string): Product | undefined {
  return state.products.find((p) => p.id === id);
}

export function productsMissingDelivery(state: MerchantState): Product[] {
  return state.products.filter((p) => p.delivery_days === null);
}

export function productsMissingAttributes(
  state: MerchantState,
  requiredByCategory: Record<string, string[]>
): Array<{ product: Product; missing: string[] }> {
  return state.products
    .map((product) => {
      const required = requiredByCategory[product.category] ?? [];
      const missing = required.filter((k) => product.attributes[k] === undefined);
      return { product, missing };
    })
    .filter((row) => row.missing.length > 0);
}

export function catalogCoverage(state: MerchantState) {
  const total = state.products.length || 1;
  const withDelivery = state.products.filter((p) => p.delivery_days !== null).length;
  const inStock = state.products.filter((p) => p.inventory > 0).length;
  const avgAiScore =
    state.products.reduce((s, p) => s + p.ai_score, 0) / total;

  return {
    total_skus: state.products.length,
    delivery_coverage_pct: Math.round((withDelivery / total) * 100),
    in_stock_pct: Math.round((inStock / total) * 100),
    avg_ai_score: Math.round(avgAiScore),
    active_offers: state.offers.filter((o) => o.active).length,
    active_bundles: state.bundles.filter((b) => b.active).length,
  };
}

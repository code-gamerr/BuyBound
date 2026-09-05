/**
 * Agent-readable catalog feed — read-only, no policy writes, no audit.
 * Used by our buyer simulator and live demo; not pushed to external platforms.
 *
 * eligibility.max_agent_discount reads live from merchant_policies (state.policy).
 */

import type { AgentCatalogProduct, MerchantState, Product } from "./types";

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

export function toAgentCatalogProduct(
  state: MerchantState,
  product: Product
): AgentCatalogProduct | null {
  if (
    !Number.isFinite(product.price) ||
    product.price < 0 ||
    !Number.isFinite(product.inventory) ||
    product.inventory < 0
  ) {
    return null;
  }
  // Exclude non-searchable products entirely (none flagged false in seed; hook for future)
  const enableSearch = product.attributes.enable_search !== false;
  if (!enableSearch) return null;

  const inStock = product.inventory > 0;
  const serviceable = product.delivery_days !== null;

  return {
    id: product.id,
    title: truncate(product.name, 150),
    description: truncate(
      product.search_text ??
        `${product.name}. ${product.brand} ${product.category}. ${product.tags.join(", ")}.`,
      5000
    ),
    category: product.category,
    brand: product.brand,
    attributes: { ...product.attributes, color: product.color, ...(product.size ? { size: product.size } : {}) },
    tags: product.tags,
    price: { amount: product.price, currency: "INR" },
    availability: { in_stock: inStock, quantity: product.inventory },
    delivery: {
      eta_days: product.delivery_days,
      serviceable,
    },
    media: {
      image_url: `https://placehold.co/400x400?text=${encodeURIComponent(product.image_hint)}`,
    },
    eligibility: {
      enable_search: true,
      enable_checkout: inStock && serviceable,
      max_agent_discount: state.policy.max_discount,
    },
    updated_at:
      product.updated_at ??
      state.catalog_updated_at ??
      "2026-01-01T00:00:00.000Z",
  };
}

/** Single source of truth for catalog feed — HTTP route and simulator both call this. */
export function getAgentCatalogProducts(state: MerchantState): AgentCatalogProduct[] {
  return state.products.flatMap((product) => {
    try {
      const mapped = toAgentCatalogProduct(state, product);
      return mapped ? [mapped] : [];
    } catch (error) {
      console.warn("Skipping malformed catalog product", {
        product_id: product?.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  });
}

export function getAgentCatalogProduct(
  state: MerchantState,
  productId: string
): AgentCatalogProduct | null {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return null;
  return toAgentCatalogProduct(state, product);
}

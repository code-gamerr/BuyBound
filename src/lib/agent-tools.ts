/**
 * Agent tool layer — pattern inspired by commercetools/commerce-mcp.
 * Thin wrappers over domain engines; policy engine gates money actions.
 */

import { createCheckoutOrder } from "./checkout";
import { computeCommerceScore } from "./commerce-score";
import { diagnoseSimulation } from "./diagnoser";
import { getProduct, listCatalog } from "./knowledge-graph";
import { getAgentCatalogProducts } from "./agent-catalog";
import { mlPredict, mlRank } from "./ml/client";
import { evaluatePolicy } from "./policy-engine";
import { runSimulationWithMl } from "./simulator";
import type { BuyerIntent, MerchantState } from "./types";

export const AGENT_TOOL_CATALOG = [
  "search_catalog",
  "get_product",
  "get_inventory",
  "get_delivery",
  "predict_purchase",
  "get_commerce_score",
  "evaluate_policy",
  "create_checkout",
] as const;

export type AgentToolName = (typeof AGENT_TOOL_CATALOG)[number];

export async function searchCatalog(
  state: MerchantState,
  query: string,
  topK = 5
) {
  const ranked = await mlRank({ query, top_k: topK });
  const hits = ranked?.results ?? [];
  const visible = new Set(getAgentCatalogProducts(state).map((product) => product.id));
  const products = hits
    .filter((hit) => visible.has(hit.product_id))
    .map((hit) => getProduct(state, hit.product_id))
    .filter(Boolean);
  return { query, products, hits };
}

export function getProductTool(state: MerchantState, productId: string) {
  const product = getProduct(state, productId);
  if (!product) throw new Error("Product not found");
  return product;
}

export function getInventory(state: MerchantState, productId: string) {
  const product = getProduct(state, productId);
  if (!product) throw new Error("Product not found");
  return {
    product_id: product.id,
    inventory: product.inventory,
    available: product.inventory > 0,
  };
}

export function getDelivery(state: MerchantState, productId: string) {
  const product = getProduct(state, productId);
  if (!product) throw new Error("Product not found");
  return {
    product_id: product.id,
    delivery_days: product.delivery_days,
    machine_verifiable: product.delivery_days !== null,
  };
}

export async function predictPurchase(
  state: MerchantState,
  intent: BuyerIntent,
  productId: string
) {
  const product = getProduct(state, productId);
  if (!product) throw new Error("Product not found");
  const discount =
    state.offers.find(
      (offer) =>
        offer.product_id === product.id &&
        offer.active &&
        new Date(offer.expires_at).getTime() > Date.now()
    )?.discount ?? 0;
  const categoryMatch = intent.category === product.category;
  const pred = await mlPredict({
    price: product.price,
    discount,
    category: product.category,
    price_gap: intent.max_price
      ? (intent.max_price - product.price) / Math.max(intent.max_price, 1)
      : 0,
    delivery_gap:
      intent.max_delivery_days !== undefined && product.delivery_days !== null
        ? (intent.max_delivery_days - product.delivery_days) /
          Math.max(intent.max_delivery_days, 1)
        : 0,
    category_match: categoryMatch ? 1 : 0,
    attribute_match_score:
      1 +
      (intent.color && intent.color === product.color ? 0.15 : 0) +
      (intent.size && intent.size === product.size ? 0.15 : 0),
    product_review_score: product.ai_score / 100,
    buyer_category_affinity: categoryMatch ? 0.75 : 0.35,
    discount_applied: discount,
    delivery_days: product.delivery_days,
    max_price: intent.max_price,
    max_delivery_days: intent.max_delivery_days,
  });
  return { intent_id: intent.id, product_id: productId, prediction: pred };
}

export function getCommerceScore(state: MerchantState) {
  return computeCommerceScore(state);
}

export function evaluatePolicyTool(
  state: MerchantState,
  action: Parameters<typeof evaluatePolicy>[1],
  ctx: Parameters<typeof evaluatePolicy>[2]
) {
  return evaluatePolicy(state.policy, action, ctx);
}

export async function createCheckoutTool(
  state: MerchantState,
  params: Parameters<typeof createCheckoutOrder>[1]
) {
  return createCheckoutOrder(state, params);
}

/** Read-only catalog snapshot for agent context windows */
export function merchantContext(state: MerchantState) {
  return {
    merchant_id: state.merchant_id,
    product_count: state.products.length,
    catalog: listCatalog(state).slice(0, 20),
    commerce_score: computeCommerceScore(state),
    policy: state.policy,
  };
}

export async function runBaselineSimulation(
  state: MerchantState,
  intents: BuyerIntent[]
) {
  return runSimulationWithMl(state, intents, "adhoc");
}

export function diagnoseLatestSimulation(
  state: MerchantState,
  reportId?: string
) {
  const report =
    state.simulations.find((s) => s.id === reportId) ?? state.simulations[0];
  if (!report) throw new Error("No simulation to diagnose");
  return diagnoseSimulation(state, report);
}

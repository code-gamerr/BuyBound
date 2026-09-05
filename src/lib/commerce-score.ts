import { productsMissingAttributes } from "./knowledge-graph";
import type { MerchantState } from "./types";

/** Measurable AI Commerce Score — every dimension maps to a verifiable ratio. */
export interface CommerceScoreBreakdown {
  catalog_completeness: number;
  price_competitiveness: number;
  inventory_reliability: number;
  delivery_coverage: number;
  policy_completeness: number;
  checkout_readiness: number;
  overall: number;
  /** Human-readable formulas for dashboard / judges */
  formulas: {
    catalog_completeness: string;
    price_competitiveness: string;
    inventory_reliability: string;
    delivery_coverage: string;
    policy_completeness: string;
    checkout_readiness: string;
    overall: string;
  };
}

const REQUIRED_BY_CATEGORY: Record<string, string[]> = {
  running_shoes: ["material", "cushioning"],
  laptop: ["ram_gb", "storage_gb", "cpu"],
  gift: ["occasion"],
  accessory: ["material"],
};

export function computeCommerceScore(state: MerchantState): CommerceScoreBreakdown {
  const products = state.products;
  const total = Math.max(1, products.length);

  const mappedProducts = products.filter(
    (product) => REQUIRED_BY_CATEGORY[product.category] !== undefined
  );
  const knownTotal = Math.max(1, mappedProducts.length);
  const mappedState = { ...state, products: mappedProducts };
  const missing = productsMissingAttributes(mappedState, REQUIRED_BY_CATEGORY);
  const attrComplete = knownTotal - missing.length;
  const catalog_completeness = Math.round((attrComplete / knownTotal) * 100);

  const priceOk = products.filter(
    (p) =>
      p.competitor_price === undefined ||
      p.price <= p.competitor_price + 150
  ).length;
  const price_competitiveness = Math.round((priceOk / total) * 100);

  const inStock = products.filter((p) => p.inventory > 0).length;
  const inventory_reliability = Math.round((inStock / total) * 100);

  const withDelivery = products.filter((p) => p.delivery_days !== null).length;
  const delivery_coverage = Math.round((withDelivery / total) * 100);

  const policy = state.policy;
  const policyChecks = [
    policy.max_discount > 0,
    policy.allowed_actions.length >= 3,
    policy.max_payment_retries >= 1,
    policy.requires_user_confirmation,
  ];
  const policy_completeness = Math.round(
    (policyChecks.filter(Boolean).length / policyChecks.length) * 100
  );

  const checkoutReady = products.filter(
    (p) => p.inventory > 0 && p.delivery_days !== null
  ).length;
  const checkout_readiness = Math.round((checkoutReady / total) * 100);

  const overall = Math.min(
    100,
    Math.round(
      catalog_completeness * 0.2 +
        price_competitiveness * 0.15 +
        inventory_reliability * 0.15 +
        delivery_coverage * 0.2 +
        policy_completeness * 0.1 +
        checkout_readiness * 0.2
    )
  );

  return {
    catalog_completeness,
    price_competitiveness,
    inventory_reliability,
    delivery_coverage,
    policy_completeness,
    checkout_readiness,
    overall,
    formulas: {
      catalog_completeness: `mapped-category SKUs with required attributes / ${knownTotal} (unmapped categories excluded)`,
      price_competitiveness: `SKUs at or below competitor + ₹150 / ${total}`,
      inventory_reliability: `in-stock SKUs / ${total}`,
      delivery_coverage: `SKUs with machine-verifiable delivery ETA / ${total}`,
      policy_completeness: `configured policy gates / 4`,
      checkout_readiness: `in-stock SKUs with delivery ETA / ${total}`,
      overall: "weighted blend (catalog 20%, price 15%, inventory 15%, delivery 20%, policy 10%, checkout 20%)",
    },
  };
}

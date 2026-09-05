import { randomUUID } from "crypto";
import { getAgentCatalogProducts } from "./agent-catalog";
import { mlRank } from "./ml/client";
import type {
  BuyerIntent,
  EvaluationResult,
  LossCategory,
  LossReason,
  MerchantState,
  Product,
  SimulationReport,
} from "./types";

export function lossCategory(reason: LossReason): LossCategory {
  switch (reason) {
    case "price_uncompetitive":
      return "PRICE";
    case "inventory_unavailable":
      return "INVENTORY";
    case "delivery_too_slow":
    case "delivery_info_missing":
      return "DELIVERY";
    case "missing_attributes":
      return "PRODUCT_ATTRIBUTE";
    case "policy_ambiguity":
      return "POLICY";
    case "checkout_failure":
      return "CHECKOUT";
    case "weak_recommendation":
    case "product_not_eligible":
    case "upsell_missed":
    case "none":
      return "RELEVANCE";
    default:
      return "RELEVANCE";
  }
}

function activeOfferDiscount(state: MerchantState, productId: string): number {
  const offer = state.offers.find(
    (o) =>
      o.product_id === productId &&
      o.active &&
      new Date(o.expires_at).getTime() > Date.now()
  );
  return offer?.discount ?? 0;
}

function effectivePrice(state: MerchantState, product: Product): number {
  return Math.max(0, product.price - activeOfferDiscount(state, product.id));
}

function productMatchesIntent(product: Product, intent: BuyerIntent): boolean {
  if (intent.category && product.category !== intent.category) {
    // accessories can still match upsell later
    if (!(intent.category === "running_shoes" && product.category === "accessory")) {
      return false;
    }
  }
  if (intent.color && product.color !== intent.color) return false;
  if (intent.size && product.size !== intent.size) return false;
  return true;
}

function scoreProduct(
  state: MerchantState,
  product: Product,
  intent: BuyerIntent
): { score: number; checks: EvaluationResult["checks"]; loss: LossReason; notes: string[] } {
  const notes: string[] = [];
  const checks = {
    product: true,
    price: true,
    size: true,
    inventory: true,
    delivery: true,
    attributes: true,
    checkout: true,
  };

  let score = product.ai_score;
  let loss: LossReason = "none";

  if (!productMatchesIntent(product, intent)) {
    checks.product = false;
    return { score: 0, checks, loss: "product_not_eligible", notes: ["Product not eligible for intent."] };
  }

  if (intent.size && product.size && product.size !== intent.size) {
    checks.size = false;
    loss = "product_not_eligible";
    notes.push("Size mismatch.");
    score -= 40;
  }

  if (product.inventory <= 0) {
    checks.inventory = false;
    loss = "inventory_unavailable";
    notes.push("Out of stock.");
    score -= 50;
  }

  const price = effectivePrice(state, product);
  if (intent.max_price !== undefined && price > intent.max_price) {
    checks.price = false;
    loss = "price_uncompetitive";
    notes.push(`Price ₹${price} exceeds budget ₹${intent.max_price}.`);
    score -= 35;
  } else if (
    product.competitor_price !== undefined &&
    price > product.competitor_price + 150
  ) {
    checks.price = false;
    if (loss === "none") loss = "price_uncompetitive";
    notes.push(
      `Price ₹${price} uncompetitive vs competitor ₹${product.competitor_price}.`
    );
    score -= 20;
  }

  if (product.delivery_days === null) {
    checks.delivery = false;
    if (loss === "none" || loss === "price_uncompetitive") {
      loss = "delivery_info_missing";
    }
    notes.push("Delivery eligibility unavailable to buying agent.");
    score -= 45;
  } else if (
    intent.max_delivery_days !== undefined &&
    product.delivery_days > intent.max_delivery_days
  ) {
    checks.delivery = false;
    if (loss === "none") loss = "delivery_too_slow";
    notes.push(
      `Delivery ${product.delivery_days}d exceeds max ${intent.max_delivery_days}d.`
    );
    score -= 40;
  } else if (product.delivery_days === 1) {
    score += 12;
    notes.push("Express delivery eligible.");
  }

  const supportedCities = new Set([
    "Bangalore",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Pune",
  ]);
  if (intent.delivery_city && !supportedCities.has(intent.delivery_city)) {
    checks.delivery = false;
    if (loss === "none") loss = "delivery_too_slow";
    notes.push(`Delivery city ${intent.delivery_city} is not serviceable.`);
    score -= 40;
  }
  if (
    intent.delivery_deadline &&
    new Date(intent.delivery_deadline).getTime() < Date.now()
  ) {
    checks.delivery = false;
    if (loss === "none") loss = "delivery_too_slow";
    notes.push("Buyer delivery deadline has already passed.");
    score -= 40;
  }

  // attribute completeness for AI buyers
  const requiredAttrs =
    product.category === "laptop"
      ? ["ram_gb", "storage_gb", "cpu", "battery_hours", "use_case"]
      : product.category === "running_shoes"
        ? ["material", "cushioning"]
        : product.category === "gift"
          ? ["recipient", "occasion"]
          : [];

  const missing = requiredAttrs.filter((k) => product.attributes[k] === undefined);
  if (missing.length > 0) {
    checks.attributes = false;
    if (loss === "none") loss = "missing_attributes";
    notes.push(`Missing AI-critical attributes: ${missing.join(", ")}.`);
    score -= 10 * missing.length;
  }

  if (intent.use_case && product.attributes.use_case !== intent.use_case) {
    if (!product.tags.includes(intent.use_case)) {
      checks.attributes = false;
      if (loss === "none") loss = "weak_recommendation";
      notes.push("Use-case signal weak for AI recommender.");
      score -= 15;
    }
  }

  // Prefer better variants when catalog_fixed / prefer express
  if (state.catalog_fixed && product.delivery_days === 1) {
    score += 18;
  }

  return { score: Math.max(0, score), checks, loss, notes };
}

/** Rule-based buyer simulator — evaluates intents against agent catalog feed (not raw DB). */
export function evaluateIntent(
  state: MerchantState,
  intent: BuyerIntent,
  similarityByProductId?: Record<string, number>,
  purchaseProbByProductId?: Record<string, number>
): EvaluationResult {
  const feedIds = new Set(getAgentCatalogProducts(state).map((p) => p.id));
  const catalogProducts = state.products.filter(
    (p) => feedIds.has(p.id) && p.category !== "accessory"
  );

  const candidates = catalogProducts
    .map((p) => {
      const scored = scoreProduct(state, p, intent);
      const sim = similarityByProductId?.[p.id];
      const pBuy = purchaseProbByProductId?.[p.id];
      if (sim !== undefined) {
        const buyTerm = pBuy !== undefined ? pBuy * 100 : scored.score;
        scored.score = Math.min(
          100,
          scored.score * 0.25 + sim * 100 * 0.4 + buyTerm * 0.35
        );
        scored.notes = [
          ...scored.notes,
          `pretrained_similarity=${sim.toFixed(3)}`,
          ...(pBuy !== undefined ? [`p_purchase=${pBuy.toFixed(3)}`] : []),
        ];
      }
      return { product: p, ...scored, pBuy };
    })
    .filter((c) => c.checks.product || c.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || a.product.id.localeCompare(b.product.id)
    );

  if (candidates.length === 0) {
    return {
      intent_id: intent.id,
      query: intent.query,
      matched: false,
      recommended_product_id: null,
      conversion_probability: 0,
      would_purchase: false,
      loss_reason: "product_not_eligible",
      loss_category: "RELEVANCE",
      checks: {
        product: false,
        price: false,
        size: false,
        inventory: false,
        delivery: false,
        attributes: false,
        checkout: false,
      },
      notes: ["No eligible products."],
      revenue_if_won: 0,
    };
  }

  const passesHardGates = (c: (typeof candidates)[number]) =>
    c.checks.inventory &&
    c.checks.delivery &&
    c.checks.price &&
    (c.checks.size || !intent.size);

  const best = candidates.find(passesHardGates) ?? candidates[0];
  const hardFail = !passesHardGates(best);

  const conversion_probability = Math.min(
    0.95,
    Math.max(
      0.02,
      best.pBuy !== undefined ? best.pBuy : best.score / 100
    )
  );
  const would_purchase = !hardFail && conversion_probability >= 0.5;

  let loss_reason: LossReason = "none";
  if (!would_purchase) {
    loss_reason = best.loss !== "none" ? best.loss : "weak_recommendation";
  }

  const price = effectivePrice(state, best.product);

  return {
    intent_id: intent.id,
    query: intent.query,
    matched: best.checks.product,
    recommended_product_id: best.product.id,
    conversion_probability: Number(conversion_probability.toFixed(3)),
    would_purchase,
    loss_reason,
    loss_category: lossCategory(loss_reason),
    checks: best.checks,
    notes: best.notes,
    revenue_if_won: would_purchase ? price : 0,
  };
}

export async function evaluateIntentWithMl(
  state: MerchantState,
  intent: BuyerIntent
): Promise<EvaluationResult> {
  const ranked = await mlRank({
    query: intent.query,
    top_k: 12,
    category: intent.category,
    color: intent.color,
    size: intent.size,
    max_price: intent.max_price,
    max_delivery_days: intent.max_delivery_days,
  });

  const similarityByProductId: Record<string, number> = {};
  const purchaseProbByProductId: Record<string, number> = {};
  if (ranked?.results?.length) {
    for (const hit of ranked.results) {
      similarityByProductId[hit.product_id] = hit.similarity;
      if (hit.p_purchase != null) {
        purchaseProbByProductId[hit.product_id] = hit.p_purchase;
      }
    }
  }

  return evaluateIntent(
    state,
    intent,
    similarityByProductId,
    purchaseProbByProductId
  );
}

export function runSimulation(
  state: MerchantState,
  intents: BuyerIntent[],
  label: SimulationReport["label"] = "adhoc",
  options: SimulationOptions = {}
): SimulationReport {
  const results = intents.map((intent) => evaluateIntent(state, intent));
  return summarizeResults(results, intents.length, label, options);
}

/** Prefer this in API routes — uses pretrained ranker + conversion when ML is up. */
export async function runSimulationWithMl(
  state: MerchantState,
  intents: BuyerIntent[],
  label: SimulationReport["label"] = "adhoc",
  options: SimulationOptions = {}
): Promise<SimulationReport> {
  const cache = new Map<
    string,
    { sim: Record<string, number>; buy: Record<string, number> }
  >();

  const results: EvaluationResult[] = [];
  for (const intent of intents) {
    const key = [
      intent.query,
      intent.category,
      intent.color,
      intent.size,
      intent.max_price,
      intent.max_delivery_days,
    ].join("|");

    let cached = cache.get(key);
    if (!cached) {
      const ranked = await mlRank({
        query: intent.query,
        top_k: 12,
        category: intent.category,
        color: intent.color,
        size: intent.size,
        max_price: intent.max_price,
        max_delivery_days: intent.max_delivery_days,
      });
      const sim: Record<string, number> = {};
      const buy: Record<string, number> = {};
      if (ranked?.results?.length) {
        for (const hit of ranked.results) {
          sim[hit.product_id] = hit.similarity;
          if (hit.p_purchase != null) buy[hit.product_id] = hit.p_purchase;
        }
      }
      cached = { sim, buy };
      cache.set(key, cached);
    }

    results.push(evaluateIntent(state, intent, cached.sim, cached.buy));
  }

  return summarizeResults(results, intents.length, label, options);
}

export interface SimulationOptions {
  /** Use stable IDs and timestamps for offline validation reports. */
  deterministic?: boolean;
  seed?: number;
}

function summarizeResults(
  results: EvaluationResult[],
  total: number,
  label: SimulationReport["label"],
  options: SimulationOptions
): SimulationReport {
  const successful = results.filter((r) => r.would_purchase);
  const lost = results.filter((r) => !r.would_purchase);

  const loss_breakdown: Record<string, number> = {};
  for (const r of lost) {
    loss_breakdown[r.loss_reason] = (loss_breakdown[r.loss_reason] ?? 0) + 1;
  }

  const revenue = successful.reduce((s, r) => s + r.revenue_if_won, 0);

  const seed = options.seed ?? 42;
  const deterministicRunAt = new Date(
    Date.UTC(2020, 0, 1) + seed * 1000 + ["before", "after", "adhoc"].indexOf(label) * 100
  ).toISOString();

  return {
    id: options.deterministic
      ? `simulation-${seed}-${label}`
      : randomUUID(),
    run_at: options.deterministic
      ? deterministicRunAt
      : new Date().toISOString(),
    label,
    total_intents: total,
    matched: results.filter((r) => r.matched).length,
    recommended: results.filter((r) => r.recommended_product_id).length,
    checkouts: successful.length,
    successful: successful.length,
    lost: lost.length,
    win_rate: Number(((successful.length / Math.max(1, total)) * 100).toFixed(1)),
    revenue,
    loss_breakdown,
    results,
  };
}

export function compareSimulations(
  before: SimulationReport,
  after: SimulationReport
) {
  const uplift =
    before.revenue === 0
      ? after.revenue > 0
        ? 100
        : 0
      : ((after.revenue - before.revenue) / before.revenue) * 100;

  return {
    before_win_rate: before.win_rate,
    after_win_rate: after.win_rate,
    before_revenue: before.revenue,
    after_revenue: after.revenue,
    revenue_uplift_pct: Number(uplift.toFixed(1)),
    recovered_opportunities: Math.max(0, after.successful - before.successful),
  };
}

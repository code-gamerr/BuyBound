import { randomUUID } from "crypto";
import { appendAudit } from "../audit";
import {
  assertMandateExecutable,
  assertMandateMatches,
  createMandate,
  markMandateExecuted,
  proposeDiscountMandate,
} from "../mandates";
import { applyPolicyToOptimization } from "../policy-engine";
import { mlReactivate } from "../ml/client";
import { bestDiscountCandidate, expectedProfitPerOrder } from "../elasticity";
import type {
  MerchantState,
  Mandate,
  OptimizationAction,
  SimulationReport,
} from "../types";

const MARGIN_RATE = 0.28;

async function selectReactivationTarget(state: MerchantState) {
  const customers = state.customers ?? [];
  const scored = await Promise.all(
    customers.map(async (customer) => {
      const prediction = await mlReactivate(customer);
      const fallback = Math.max(
        0.05,
        Math.min(
          0.95,
          0.7 -
            customer.recency_days / 365 +
            Math.min(customer.frequency, 10) * 0.025
        )
      );
      return {
        customer,
        prediction,
        probability:
          prediction?.available && prediction.p_repeat_purchase != null
            ? prediction.p_repeat_purchase
            : fallback,
      };
    })
  );
  return scored.sort((left, right) => left.probability - right.probability)[0];
}

function pushOpt(
  state: MerchantState,
  draft: Parameters<typeof applyPolicyToOptimization>[1],
  execute: boolean,
  suppliedMandate?: Mandate,
  modelVersion?: string
): OptimizationAction {
  const gated = applyPolicyToOptimization(state, draft);
  const mandate =
    suppliedMandate ??
    (draft.action === "offer_discount" && draft.product_id && draft.proposed_discount
      ? proposeDiscountMandate(state, {
          agent_id: `${draft.agent}_agent`,
          amount: draft.proposed_discount,
          product_id: draft.product_id,
          model_version: modelVersion,
        })
      : draft.action === "add_bundle" &&
          draft.bundle_ids?.[0] &&
          draft.proposed_discount
        ? createMandate(state, {
            agent_id: `${draft.agent}_agent`,
            scope: "bundle",
            proposed_action: {
              type: "bundle",
              bundle_id: draft.bundle_ids[0],
              discount: draft.proposed_discount,
              currency: "INR",
            },
            model_version: modelVersion,
          })
      : undefined);
  const action: OptimizationAction = {
    id: randomUUID(),
    ...gated,
    executed: false,
    mandate_id: mandate?.mandate_id,
    model_version: modelVersion,
  };

  if (mandate) {
    if (draft.action === "offer_discount" && draft.product_id && draft.proposed_discount) {
      assertMandateMatches(mandate, "discount", {
        type: "discount",
        amount: draft.proposed_discount,
        currency: "INR",
        product_id: draft.product_id,
      });
    } else if (
      draft.action === "add_bundle" &&
      draft.bundle_ids?.[0] &&
      draft.proposed_discount
    ) {
      assertMandateMatches(mandate, "bundle", {
        type: "bundle",
        bundle_id: draft.bundle_ids[0],
        discount: draft.proposed_discount,
        currency: "INR",
      });
    }
  }

  const canExecute =
    execute &&
    gated.policy_result === "APPROVED" &&
    (!mandate ||
      !mandate.requires_confirmation ||
      mandate.user_approval_status === "approved");
  if (canExecute) {
    const catalogUpdate = new Date().toISOString();
    if (mandate) {
      assertMandateExecutable(mandate, state);
      markMandateExecuted(state, mandate.mandate_id);
    }
    action.executed = true;
    if (action.action === "offer_discount" && action.product_id && action.proposed_discount) {
      state.offers.push({
        id: randomUUID(),
        product_id: action.product_id,
        discount: action.proposed_discount,
        reason: action.reason,
        created_by: action.agent,
        active: true,
        expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
        target_customer_id: action.target_customer_id,
      });
      state.campaign_spend += action.proposed_discount;
      state.catalog_updated_at = catalogUpdate;
    }
    if (action.action === "add_bundle" && action.proposed_discount) {
      state.campaign_spend += action.proposed_discount;
    }
    if (action.action === "fix_attributes" && action.product_id && action.attribute_fixes) {
      const product = state.products.find((p) => p.id === action.product_id);
      if (product) {
        product.attributes = { ...product.attributes, ...action.attribute_fixes };
        if (action.attribute_fixes.delivery_days !== undefined) {
          product.delivery_days = Number(action.attribute_fixes.delivery_days);
        }
        product.ai_score = Math.min(95, product.ai_score + 12);
        product.updated_at = catalogUpdate;
        state.catalog_updated_at = catalogUpdate;
      }
    }
    if (action.action === "prefer_variant") {
      state.catalog_fixed = true;
      state.catalog_updated_at = catalogUpdate;
      for (const p of state.products) {
        if (p.delivery_days === null) {
          p.delivery_days = p.category === "running_shoes" ? 1 : 2;
          p.attributes = {
            ...p.attributes,
            delivery_sla: p.delivery_days === 1 ? "tomorrow" : "standard_2d",
          };
          p.ai_score = Math.min(95, p.ai_score + 15);
          p.updated_at = catalogUpdate;
        }
        if (p.category === "laptop" && p.attributes.battery_hours === undefined) {
          p.attributes.battery_hours = 10;
          p.attributes.use_case = p.attributes.use_case ?? "programming";
          p.ai_score = Math.min(95, p.ai_score + 10);
          p.updated_at = catalogUpdate;
        }
        if (p.category === "running_shoes" && p.attributes.cushioning === undefined) {
          p.attributes.cushioning = "medium";
          p.ai_score = Math.min(95, p.ai_score + 8);
          p.updated_at = catalogUpdate;
        }
      }
    }
    // The caller adds the bundle only after this gated action is approved.
  }

  state.optimizations.unshift(action);
  appendAudit(state, {
    agent_id: `${action.agent}_agent`,
    agent_version: "1.0.0",
    event_type: `optimization.${action.action}`,
    product_selected: action.product_id,
    reason: action.reason,
    policy_checked: true,
    policy_result: action.policy_result,
    discount: action.proposed_discount,
    final_result: action.executed ? "executed" : action.policy_result.toLowerCase(),
    meta: {
      policy_reason: action.policy_reason,
      mandate_id: mandate?.mandate_id,
      model_version: action.model_version,
    },
  });

  return action;
}

/** Demonstrate an over-limit proposal followed by a bounded proposal. */
export function demoPolicyMoment(state: MerchantState): {
  blocked: OptimizationAction;
  approved: OptimizationAction;
  mandates: { blocked: Mandate; approved: Mandate };
} {
  const product =
    state.products.find(
      (p) =>
        p.category === "running_shoes" &&
        p.color === "black" &&
        p.competitor_price !== undefined &&
        p.price >= p.competitor_price
    ) ??
    state.products.find((p) => p.category === "running_shoes") ??
    state.products[0];

  const blockedMandate = proposeDiscountMandate(state, {
    agent_id: "offer_agent_v1",
    amount: 700,
    product_id: product.id,
  });
  const blockedEconomics = expectedProfitPerOrder(product.price, 700);

  const blocked = pushOpt(
    state,
    {
      agent: "offer",
      action: "offer_discount",
      product_id: product.id,
      proposed_discount: 700,
      reason:
        "Offer agent proposed ₹700 to beat competitor and win black runner intents.",
      expected_conversion_lift: 0.04,
      expected_revenue_lift: blockedEconomics.expected_profit,
    },
    true,
    blockedMandate
  );

  const approvedMandate = proposeDiscountMandate(state, {
    agent_id: "offer_agent_v1",
    amount: 350,
    product_id: product.id,
  });
  const approvedEconomics = expectedProfitPerOrder(product.price, 350);

  const approved = pushOpt(
    state,
    {
      agent: "offer",
      action: "offer_discount",
      product_id: product.id,
      proposed_discount: 350,
      reason:
        "Offer agent adjusted to ₹350 — within max_discount ₹500 and profitable.",
      expected_conversion_lift: 0.026,
      expected_revenue_lift: approvedEconomics.expected_profit,
    },
    true,
    approvedMandate
  );

  return { blocked, approved, mandates: { blocked: blockedMandate, approved: approvedMandate } };
}

export async function runGrowthOptimizations(
  state: MerchantState,
  report: SimulationReport,
  opts: { include_policy_demo?: boolean; experiment_run_id?: string } = {}
): Promise<OptimizationAction[]> {
  const actions: OptimizationAction[] = [];
  if (
    opts.include_policy_demo &&
    state.demo_phase === "optimized" &&
    state.optimizations.some(
      (action) => action.experiment_run_id === opts.experiment_run_id
    )
  ) {
    return actions;
  }

  // 1) Catalog / delivery fixes (prefer_variant + attribute fix)
  actions.push(
    pushOpt(
      state,
      {
        agent: "catalog",
        action: "prefer_variant",
        reason:
          "Prefer express-eligible variants and backfill missing delivery SLAs so AI buyers can evaluate eligibility.",
        expected_conversion_lift: 0.18,
        expected_revenue_lift: report.revenue * 0.35,
      },
      true
    )
  );

  // Fix missing laptop attributes (any incomplete laptop)
  const laptop = state.products.find(
    (p) =>
      p.category === "laptop" &&
      (p.attributes.battery_hours === undefined || p.attributes.use_case === undefined)
  );
  if (laptop) {
    actions.push(
      pushOpt(
        state,
        {
          agent: "catalog",
          action: "fix_attributes",
          product_id: laptop.id,
          attribute_fixes: {
            battery_hours: 10,
            gpu: "integrated",
            use_case: "programming",
          },
          reason: "Backfill AI-critical laptop attributes for programming intents.",
          expected_conversion_lift: 0.08,
          expected_revenue_lift: 80000,
        },
        true
      )
    );
  }

  // Score an eligible offer candidate on every run, including the theatrical
  // policy scene, so the live agent trace always proves model participation.
  const modelCandidate = state.products.find(
    (p) =>
      p.competitor_price !== undefined &&
      p.price > p.competitor_price &&
      p.category === "running_shoes"
  );
  if (modelCandidate) {
    const customerScore = await selectReactivationTarget(state);
    appendAudit(state, {
      agent_id: "offer_agent",
      agent_version: "1.0.0",
      event_type: "offer.propensity_scored",
      product_selected: modelCandidate.id,
      customer_id: customerScore?.customer.customer_id,
      reason: customerScore?.prediction?.available
        ? "Real-data reactivation model scored a retention-offer candidate."
        : "Reactivation model unavailable; deterministic retention fallback used.",
      policy_checked: false,
      model_version: customerScore?.prediction?.model_version,
      final_result: customerScore
        ? `p_repeat_purchase=${customerScore.probability.toFixed(3)}`
        : "elasticity_fallback",
      meta: {
        source: customerScore?.prediction?.available
          ? "real_reactivation_model"
          : "retention_heuristic",
        fallback_reason: customerScore?.prediction?.fallback,
      },
    });
  }

  // 2) Pricing / offer agent — optional theatrical blocked→approved
  if (opts.include_policy_demo) {
    const { blocked, approved } = demoPolicyMoment(state);
    actions.push(blocked, approved);
  } else {
    const pricey = state.products.find(
      (p) =>
        p.competitor_price !== undefined &&
        p.price > p.competitor_price &&
        p.category === "running_shoes"
    );
    if (pricey) {
      const pricing = bestDiscountCandidate(
        pricey.price,
        [150, 250, 350],
        state.policy.max_discount
      );
      const proposedDiscount = pricing.discount;
      if (proposedDiscount <= 0) {
        state.demo_phase = "optimized";
        return actions;
      }
      const customerScore = await selectReactivationTarget(state);
      const fallback = expectedProfitPerOrder(pricey.price, proposedDiscount);
      const probability = customerScore?.probability ?? fallback.conversion;
      const offerLift = Math.min(0.15, Math.max(0.01, 0.2 - probability * 0.1));
      const averageOrderValue =
        customerScore?.customer.avg_order_value ?? pricey.price;
      const expectedProfit = Number(
        (offerLift * averageOrderValue - proposedDiscount).toFixed(2)
      );
      appendAudit(state, {
        agent_id: "offer_agent",
        agent_version: "1.0.0",
        event_type: "offer.propensity_scored",
        product_selected: pricey.id,
        customer_id: customerScore?.customer.customer_id,
        reason: customerScore?.prediction?.available
          ? "Real-data reactivation propensity informed the retention offer."
          : "Reactivation model unavailable; deterministic retention fallback used.",
        policy_checked: false,
        final_result: `expected_profit=₹${expectedProfit.toFixed(2)}`,
        model_version: customerScore?.prediction?.model_version,
        meta: {
          source: customerScore?.prediction?.available
            ? "real_reactivation_model"
            : "retention_heuristic",
          fallback_reason: customerScore?.prediction?.fallback,
          p_repeat_purchase: probability,
          offer_lift: offerLift,
        },
      });
      if (expectedProfit > 0) {
        actions.push(
          pushOpt(
            state,
            {
              agent: "pricing",
              action: "offer_discount",
              product_id: pricey.id,
              proposed_discount: proposedDiscount,
              target_customer_id: customerScore?.customer.customer_id,
              reason: `₹${proposedDiscount} incentive expected to lift conversion while remaining under max_discount ₹${state.policy.max_discount}.`,
              expected_conversion_lift: probability,
              expected_revenue_lift: expectedProfit,
            },
            true,
            undefined,
            customerScore?.prediction?.model_version
          )
        );
      }
    }
  }

  // 3) Upsell bundle agent
  const shoe =
    state.products.find(
      (p) => p.category === "running_shoes" && p.delivery_days === 1 && p.inventory > 0
    ) ?? state.products.find((p) => p.category === "running_shoes" && p.inventory > 0);
  const socks =
    state.products.find(
      (p) =>
        p.category === "accessory" &&
        p.inventory > 0 &&
        (p.attributes.complementary_to === "running_shoes" ||
          p.tags?.includes("upsell"))
    ) ??
    state.products.find(
      (p) => p.tags?.includes("upsell") && p.inventory > 0
    );
  const existingBundle = shoe
    ? state.bundles.find(
        (bundle) =>
          bundle.active &&
          bundle.product_ids.includes(shoe.id) &&
          bundle.product_ids.some((id) => id !== shoe.id)
      )
    : undefined;
  if (shoe && socks && !existingBundle) {
    const bundleId = randomUUID();
    const bundleDiscount = 150;
    const incrementalMargin = Math.max(
      0,
      (socks.price - bundleDiscount) * MARGIN_RATE
    );
    const fallback = expectedProfitPerOrder(socks.price, bundleDiscount);
    const customerScore = await selectReactivationTarget(state);
    const probability = customerScore?.probability ?? fallback.conversion;
    const expectedProfit = Number((probability * incrementalMargin).toFixed(2));
    if (expectedProfit <= 0) {
      state.demo_phase = "optimized";
      state.ai_commerce_score = Math.min(94, state.ai_commerce_score + 28);
      return actions;
    }
    const bundle = {
      id: bundleId,
      name: "Runner Essentials Bundle",
      product_ids: [shoe.id, socks.id],
      discount: bundleDiscount,
      active: true,
    };
    const bundleAction = pushOpt(
      state,
      {
        agent: "upsell",
        action: "add_bundle",
        product_id: shoe.id,
        bundle_ids: [bundleId],
        proposed_discount: bundleDiscount,
        reason: "Attach complementary accessory as profitable upsell at checkout.",
        expected_conversion_lift: 0.01,
        expected_revenue_lift: expectedProfit,
      },
      true,
      undefined,
      customerScore?.prediction?.model_version
    );
    if (bundleAction.executed) state.bundles.push(bundle);
    actions.push(bundleAction);
  }

  state.ai_commerce_score = Math.min(94, state.ai_commerce_score + 28);
  state.demo_phase = "optimized";
  for (const action of actions) {
    action.experiment_run_id = opts.experiment_run_id;
  }
  return actions;
}

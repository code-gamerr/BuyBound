import { diagnoseSimulation } from "./diagnoser";
import { computeCommerceScore } from "./commerce-score";
import { computeKpis } from "./metrics";
import { compareSimulations } from "./simulator";
import type { MerchantState } from "./types";

export type GrowthReport = {
  score: number;
  score_breakdown: ReturnType<typeof computeCommerceScore>;
  buyer_opportunities: number;
  qualified_opportunities: number;
  win_rate: number;
  checkout_conversion_pct: number;
  baseline_revenue: number;
  optimized_revenue: number;
  incremental_revenue: number;
  revenue_uplift_pct: number;
  optimization_cost: number;
  optimization_roi: number | null;
  diagnosis_headline: string;
  lost_opportunities: Array<{
    reason: string;
    title: string;
    pct: number;
    estimated_lost_revenue: number;
    recommendation: string;
    fixable_automatically: boolean;
    product_ids: string[];
  }>;
  actions: Array<{
    id: string;
    priority: "HIGH" | "MEDIUM";
    product_id?: string;
    product_name?: string;
    agent: string;
    problem: string;
    action_label: string;
    expected_impact: number;
    proposed_discount?: number;
    policy_result: string;
    policy_reason: string;
    executed: boolean;
    mandate_id?: string;
    approval_status?: string;
  }>;
  policy_gate: {
    blocked?: {
      product_name?: string;
      proposed_discount?: number;
      policy_reason: string;
      reason: string;
    };
    approved?: {
      product_name?: string;
      proposed_discount?: number;
      policy_reason: string;
      reason: string;
      expected_conversion_lift: number;
      executed: boolean;
    };
  };
  simulation: {
    intents_tested: number;
    successful_recommendations: number;
    checkout_ready: number;
    completed_purchases: number;
    before_win_rate: number;
    after_win_rate: number;
    win_rate_delta_pp: number;
    recovered_opportunities: number;
  } | null;
  buyer_example: {
    intent: string;
    before_lost: boolean;
    before_reason: string;
    after_won: boolean;
    after_action: string;
  } | null;
  impact: {
    before_win_rate: number;
    after_win_rate: number;
    before_revenue: number;
    after_revenue: number;
    incremental_revenue: number;
    revenue_uplift_pct: number;
    agent_transactions: number;
    policy_violations: number;
    audited_transactions: number;
    audited_total: number;
    audit_completeness_pct: number;
  } | null;
};

function productName(state: MerchantState, id?: string) {
  if (!id) return undefined;
  return state.products.find((p) => p.id === id)?.name;
}

function actionLabel(action: string, discount?: number) {
  switch (action) {
    case "offer_discount":
      return discount
        ? `Create ₹${discount} bounded incentive`
        : "Create bounded incentive";
    case "fix_attributes":
      return "Backfill missing AI-readable attributes";
    case "prefer_variant":
      return "Expose delivery ETA / prefer eligible variants";
    case "add_bundle":
      return "Bundle with complementary accessory";
    case "retry_payment":
      return "Retry payment under policy";
    default:
      return action.replace(/_/g, " ");
  }
}

export function buildGrowthReport(state: MerchantState): GrowthReport {
  const kpis = computeKpis(state);
  const before = state.simulations.find((s) => s.label === "before");
  const after = state.simulations.find((s) => s.label === "after");
  const diagnosis = before ? diagnoseSimulation(state, before) : null;
  const scoreBreakdown =
    diagnosis?.score_breakdown ?? computeCommerceScore(state);
  const comparison =
    before && after ? compareSimulations(before, after) : null;

  const baseline = before?.revenue ?? 0;
  const optimized = after?.revenue ?? baseline;
  const incremental = optimized - baseline;
  const checkoutConversion =
    (kpis.checkouts ?? 0) > 0
      ? Number(
          (
            ((kpis.successful_payments ?? 0) / Math.max(1, kpis.checkouts)) *
            100
          ).toFixed(1)
        )
      : 0;

  const blocked = state.optimizations.find(
    (o) => o.policy_result === "BLOCKED" && o.proposed_discount === 700
  );
  const approved = state.optimizations.find(
    (o) => o.policy_result === "APPROVED" && o.proposed_discount === 350
  );

  const lostExample =
    before?.results.find((r) => !r.would_purchase && r.loss_reason !== "none") ??
    null;
  const recoveredExample =
    after && lostExample
      ? after.results.find(
          (r) => r.query === lostExample.query && r.would_purchase
        )
      : (after?.results.find((r) => r.would_purchase) ?? null);

  const policyViolations = state.optimizations.filter(
    (o) => o.policy_result === "BLOCKED"
  ).length;
  const paidOrders = state.orders.filter((o) => o.status === "paid");

  const actions = state.optimizations
    .slice(0, 8)
    .map((o, idx) => ({
      id: o.id,
      priority: (idx < 3 ? "HIGH" : "MEDIUM") as "HIGH" | "MEDIUM",
      product_id: o.product_id,
      product_name: productName(state, o.product_id),
      agent: o.agent,
      problem: o.reason,
      action_label: actionLabel(o.action, o.proposed_discount),
      expected_impact: Math.round(o.expected_revenue_lift || 0),
      proposed_discount: o.proposed_discount,
      policy_result: o.policy_result,
      policy_reason: o.policy_reason,
      executed: o.executed,
      mandate_id: o.mandate_id,
      approval_status: o.mandate_id
        ? state.mandates.find((m) => m.mandate_id === o.mandate_id)?.user_approval_status
        : undefined,
    }));

  return {
    score: diagnosis?.ai_commerce_score ?? scoreBreakdown.overall,
    score_breakdown: scoreBreakdown,
    buyer_opportunities: before?.total_intents ?? kpis.queries ?? 0,
    qualified_opportunities: before?.matched ?? kpis.eligible ?? 0,
    win_rate: after?.win_rate ?? before?.win_rate ?? kpis.win_rate ?? 0,
    checkout_conversion_pct: checkoutConversion,
    baseline_revenue: baseline,
    optimized_revenue: optimized,
    incremental_revenue: incremental,
    revenue_uplift_pct:
      comparison?.revenue_uplift_pct ?? kpis.revenue_uplift_pct ?? 0,
    optimization_cost: kpis.campaign_spend ?? 0,
    optimization_roi:
      typeof kpis.optimization_roi === "number" ? kpis.optimization_roi : null,
    diagnosis_headline:
      diagnosis?.headline ?? "Run a simulation to diagnose losses.",
    lost_opportunities: (diagnosis?.items ?? []).map((item) => ({
      reason: item.reason,
      title: item.title,
      pct: item.pct,
      estimated_lost_revenue: item.estimated_monthly_impact,
      recommendation: item.recommendation,
      fixable_automatically: item.fixable_automatically,
      product_ids: item.affected_product_ids,
    })),
    actions,
    policy_gate: {
      blocked: blocked
        ? {
            product_name: productName(state, blocked.product_id),
            proposed_discount: blocked.proposed_discount,
            policy_reason: blocked.policy_reason,
            reason: blocked.reason,
          }
        : undefined,
      approved: approved
        ? {
            product_name: productName(state, approved.product_id),
            proposed_discount: approved.proposed_discount,
            policy_reason: approved.policy_reason,
            reason: approved.reason,
            expected_conversion_lift: approved.expected_conversion_lift,
            executed: approved.executed,
          }
        : undefined,
    },
    simulation: before
      ? {
          intents_tested: before.total_intents,
          successful_recommendations: before.recommended,
          checkout_ready: before.checkouts,
          completed_purchases: after?.successful ?? before.successful,
          before_win_rate: before.win_rate,
          after_win_rate: after?.win_rate ?? before.win_rate,
          win_rate_delta_pp: Number(
            ((after?.win_rate ?? before.win_rate) - before.win_rate).toFixed(1)
          ),
          recovered_opportunities: comparison?.recovered_opportunities ?? 0,
        }
      : null,
    buyer_example: lostExample
      ? {
          intent: lostExample.query,
          before_lost: true,
          before_reason: String(lostExample.loss_reason).replace(/_/g, " "),
          after_won: Boolean(recoveredExample?.would_purchase),
          after_action:
            approved?.reason ??
            "Structured catalog + policy-gated offer applied",
        }
      : null,
    impact: comparison
      ? {
          before_win_rate: comparison.before_win_rate,
          after_win_rate: comparison.after_win_rate,
          before_revenue: comparison.before_revenue,
          after_revenue: comparison.after_revenue,
          incremental_revenue: incremental,
          revenue_uplift_pct: comparison.revenue_uplift_pct,
          agent_transactions: after?.successful ?? paidOrders.length,
          policy_violations: policyViolations,
          audited_transactions: paidOrders.filter((order) =>
            state.audit.some(
              (event) =>
                event.order_id === order.razorpay_order_id &&
                event.event_type.startsWith("payment.")
            )
          ).length,
          audited_total: paidOrders.length,
          audit_completeness_pct: kpis.audit_completeness_pct ?? 100,
        }
      : null,
  };
}

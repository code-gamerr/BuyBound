import { auditCompleteness } from "./audit";
import type { MerchantState, SimulationReport } from "./types";

export function computeKpis(state: MerchantState) {
  const before = state.simulations.find((s) => s.label === "before");
  const after = state.simulations.find((s) => s.label === "after");
  const latest =
    after ??
    before ??
    state.simulations[0] ??
    null;

  const paid = state.orders.filter((o) => o.status === "paid");
  // OrderRecord.amount is already the post-discount payable amount.
  const aiRevenue = paid.reduce((s, o) => s + o.amount, 0);

  let revenueUplift: number | null = null;
  if (before && after) {
    revenueUplift =
      before.revenue === 0
        ? after.revenue > 0
          ? 100
          : 0
        : Number(
            (((after.revenue - before.revenue) / before.revenue) * 100).toFixed(1)
          );
  }

  const discountCost = state.campaign_spend;
  const incrementalProfit =
    before && after ? after.revenue - before.revenue - discountCost : null;

  const slim = (report: SimulationReport | undefined) =>
    report
      ? {
          id: report.id,
          label: report.label,
          win_rate: report.win_rate,
          revenue: report.revenue,
          successful: report.successful,
          lost: report.lost,
          total_intents: report.total_intents,
          loss_breakdown: report.loss_breakdown,
        }
      : null;

  return {
    ai_commerce_score: state.ai_commerce_score,
    demo_phase: state.demo_phase,
    queries: latest?.total_intents ?? 0,
    eligible: latest?.matched ?? 0,
    recommendations: latest?.recommended ?? 0,
    checkouts: latest?.checkouts ?? 0,
    // Keep simulated funnel results separate from settled payment results.
    // A simulation win is not a payment and must not be presented as revenue.
    successful_payments: paid.length,
    ai_revenue: aiRevenue,
    revenue_uplift_pct: revenueUplift,
    lost_opportunities: latest?.lost ?? 0,
    win_rate: latest?.win_rate ?? 0,
    before: slim(before),
    after: slim(after),
    optimization_roi:
      incrementalProfit !== null && discountCost > 0
        ? Number((incrementalProfit / discountCost).toFixed(2))
        : incrementalProfit !== null
          ? incrementalProfit
          : null,
    audit_completeness_pct: auditCompleteness(state),
    loss_breakdown: latest?.loss_breakdown ?? {},
    policy: state.policy,
    campaign_spend: state.campaign_spend,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function simulationSummary(report: SimulationReport) {
  return {
    id: report.id,
    label: report.label,
    win_rate: report.win_rate,
    revenue: report.revenue,
    successful: report.successful,
    lost: report.lost,
    total: report.total_intents,
    loss_breakdown: report.loss_breakdown,
  };
}

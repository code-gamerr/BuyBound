import { computeCommerceScore } from "./commerce-score";
import type { EvaluationResult, LossReason, MerchantState, SimulationReport } from "./types";

export interface DiagnosisItem {
  reason: LossReason;
  count: number;
  pct: number;
  estimated_monthly_impact: number;
  title: string;
  recommendation: string;
  fixable_automatically: boolean;
  affected_product_ids: string[];
}

export interface DiagnosisReport {
  ai_commerce_score: number;
  score_breakdown: ReturnType<typeof computeCommerceScore>;
  total_lost: number;
  items: DiagnosisItem[];
  headline: string;
}

const REASON_COPY: Record<
  string,
  { title: string; recommendation: string; auto: boolean }
> = {
  delivery_info_missing: {
    title: "Delivery information unavailable to AI buyers",
    recommendation:
      "Publish delivery SLA on affected SKUs and prefer express-eligible variants.",
    auto: true,
  },
  delivery_too_slow: {
    title: "Delivery SLA too slow for buyer intent",
    recommendation: "Recommend faster variants or add express shipping offers.",
    auto: true,
  },
  price_uncompetitive: {
    title: "Price competitiveness hurting AI selection",
    recommendation: "Propose bounded discounts within merchant policy.",
    auto: true,
  },
  missing_attributes: {
    title: "Missing AI-critical catalog attributes",
    recommendation: "Backfill material, cushioning, use-case, battery, etc.",
    auto: true,
  },
  inventory_unavailable: {
    title: "Inventory stockouts blocking purchase",
    recommendation: "Surface alternate in-stock variants to the buying agent.",
    auto: true,
  },
  product_not_eligible: {
    title: "Catalog coverage gaps for buyer intents",
    recommendation: "Expand variants or improve category tagging.",
    auto: false,
  },
  weak_recommendation: {
    title: "Weak recommendation signals",
    recommendation: "Improve ranking features and use-case metadata.",
    auto: true,
  },
  upsell_missed: {
    title: "Missed profitable upsell opportunities",
    recommendation: "Attach complementary bundles at checkout.",
    auto: true,
  },
  checkout_failure: {
    title: "Checkout / payment friction",
    recommendation: "Enable policy-controlled payment retries and fallbacks.",
    auto: true,
  },
  policy_ambiguity: {
    title: "Ambiguous return / purchase policy",
    recommendation: "Expose machine-readable policy to AI buyers.",
    auto: false,
  },
  none: {
    title: "No issue",
    recommendation: "N/A",
    auto: false,
  },
};

// Simulator-only assumption: 35% of recoverable lost demand is addressable
// monthly until merchant traffic data is available. This is not observed uplift.
export const ASSUMED_MONTHLY_RECOVERY_RATE = 0.35;

export function diagnoseSimulation(
  state: MerchantState,
  report: SimulationReport
): DiagnosisReport {
  const lost = report.results.filter((r) => !r.would_purchase);
  const items: DiagnosisItem[] = Object.entries(report.loss_breakdown)
    .map(([reason, count]) => {
      const affected = Array.from(
        new Set(
          lost
            .filter((r) => r.loss_reason === reason)
            .map((r) => r.recommended_product_id)
            .filter(Boolean) as string[]
        )
      );
      const avgTicket =
        report.successful > 0 ? report.revenue / report.successful : 0;
      const copy = REASON_COPY[reason] ?? {
        title: reason,
        recommendation: "Investigate.",
        auto: false,
      };
      return {
        reason: reason as LossReason,
        count,
        pct: Number(((count / Math.max(1, report.lost)) * 100).toFixed(1)),
        estimated_monthly_impact: Math.round(
          count * avgTicket * ASSUMED_MONTHLY_RECOVERY_RATE
        ),
        title: copy.title,
        recommendation: copy.recommendation,
        fixable_automatically: copy.auto,
        affected_product_ids: affected,
      };
    })
    .sort((a, b) => b.count - a.count);

  const top = items[0];
  const headline = top
    ? `You lost ${top.pct}% of AI purchase opportunities because ${top.title.toLowerCase()}.`
    : "No lost opportunities detected in this run.";

  const scoreBreakdown = computeCommerceScore(state);
  const winRateBlend = Math.round(
    report.win_rate * ASSUMED_MONTHLY_RECOVERY_RATE
  );
  const ai_commerce_score = Math.min(
    100,
    Math.round(scoreBreakdown.overall * 0.65 + winRateBlend)
  );

  return {
    ai_commerce_score,
    score_breakdown: scoreBreakdown,
    total_lost: report.lost,
    items,
    headline,
  };
}

export function summarizeLostExample(result: EvaluationResult) {
  return {
    query: result.query,
    checks: result.checks,
    loss_reason: result.loss_reason,
    notes: result.notes,
    conversion_probability: result.conversion_probability,
  };
}

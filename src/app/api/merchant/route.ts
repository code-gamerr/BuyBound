import { NextResponse } from "next/server";
import { computeCommerceScore } from "@/lib/commerce-score";
import { loadState, resetState } from "@/lib/store";
import { computeKpis } from "@/lib/metrics";
import { catalogCoverage } from "@/lib/knowledge-graph";
import { mlHealth } from "@/lib/ml/client";
import { loadCatalogFile } from "@/lib/catalog";
import { buildGrowthReport } from "@/lib/growth-report";
import { requireApiKey } from "@/lib/auth";
import { getKeyId, paymentMode } from "@/lib/razorpay";

export async function GET() {
  const state = await loadState();
  const ml = await mlHealth();
  const catalogFile = await loadCatalogFile();
  return NextResponse.json({
    merchant: {
      id: state.merchant_id,
      name: state.name,
      category: state.category,
      payment_mode: paymentMode(),
      razorpay_key_id:
        paymentMode() === "razorpay_test" ? getKeyId() : undefined,
      ai_commerce_score: state.ai_commerce_score,
      demo_phase: state.demo_phase,
      policy: state.policy,
      campaign_spend: state.campaign_spend,
      catalog_fixed: state.catalog_fixed,
    },
    catalog_coverage: catalogCoverage(state),
    commerce_score: computeCommerceScore(state),
    catalog_source: catalogFile?.source ?? "legacy_seed",
    ml,
    products: state.products,
    bundles: state.bundles,
    offers: state.offers,
    kpis: computeKpis(state),
    growth_report: buildGrowthReport(state),
    recent_optimizations: state.optimizations.slice(0, 20),
    recent_orders: state.orders.slice(0, 20),
    recent_audit: state.audit.slice(0, 200),
    simulations: state.simulations.map((s) => ({
      id: s.id,
      label: s.label,
      run_at: s.run_at,
      total_intents: s.total_intents,
      successful: s.successful,
      lost: s.lost,
      win_rate: s.win_rate,
      revenue: s.revenue,
      loss_breakdown: s.loss_breakdown,
    })),
  });
}

export async function DELETE(req: Request) {
  // Reset mutates merchant state and is protected like other control actions.
  const auth = requireApiKey(req);
  if (auth) return auth;
  const state = await resetState();
  return NextResponse.json({ ok: true, merchant_id: state.merchant_id });
}

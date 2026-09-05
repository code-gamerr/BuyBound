"use client";

import { useCallback, useEffect, useState } from "react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter, SiteShell } from "@/components/site-footer";
import { AuditTrail } from "@/components/audit-trail";
import { FunnelStats, KpiStrip, LossBreakdown } from "@/components/kpi-cards";
import { IntentPlayground } from "@/components/intent-playground";
import {
  CommerceGrowthReportCard,
  ImpactFinaleCard,
  LostOpportunityCard,
} from "@/components/growth-report";
import { formatInr } from "@/lib/format";
import type { GrowthReport } from "@/lib/growth-report";
import { apiJsonHeaders } from "@/lib/client-api";

type MerchantPayload = {
  merchant: {
    name: string;
    ai_commerce_score: number;
    demo_phase: string;
    policy: {
      max_discount: number;
      max_order_value: number;
      max_campaign_budget: number;
      approval_required_above: number;
      allowed_actions: string[];
    };
  };
  products: Array<{
    id: string;
    name: string;
    price: number;
    delivery_days: number | null;
    inventory: number;
    ai_score: number;
    category: string;
  }>;
  offers: Array<{
    product_id: string;
    discount: number;
    reason: string;
    active: boolean;
  }>;
  bundles: Array<{ name: string; discount: number; active: boolean }>;
  kpis: {
    ai_commerce_score: number;
    queries: number;
    eligible: number;
    recommendations: number;
    checkouts: number;
    successful_payments: number;
    ai_revenue: number;
    revenue_uplift_pct: number | null;
    lost_opportunities: number;
    win_rate: number;
    audit_completeness_pct: number;
    loss_breakdown: Record<string, number>;
  };
  recent_optimizations: Array<{
    id: string;
    agent: string;
    action: string;
    proposed_discount?: number;
    reason: string;
    policy_result: string;
    policy_reason: string;
    executed: boolean;
  }>;
  recent_audit: Array<{
    id: string;
    timestamp: string;
    agent_id: string;
    event_type: string;
    reason?: string;
    policy_result?: string;
    discount?: number;
    order_id?: string;
    payment_status?: string;
    failure_reason?: string;
    final_result?: string;
  }>;
  growth_report?: GrowthReport;
  catalog_source?: string;
  ml?: {
    ok: boolean;
    conversion_loaded?: boolean;
    reactivation_loaded?: boolean;
    model?: {
      model_id?: string;
      device?: string;
      pooling?: string;
      embedding_dim?: number;
      conversion_model_loaded?: boolean;
      reactivation_model_loaded?: boolean;
      reactivation_metrics?: {
        test_auc_roc?: number | null;
        source?: string;
      };
      conversion_metrics?: {
        roc_auc?: number | null;
        accuracy?: number;
        average_precision?: number | null;
        test_rows?: number;
      };
    };
    error?: string;
  };
};

function policyChip(result: string) {
  if (result === "APPROVED") return "chip chip-ok !cursor-default";
  if (result === "BLOCKED") return "chip chip-bad !cursor-default";
  return "chip chip-warn !cursor-default";
}

export default function DashboardPage() {
  const [data, setData] = useState<MerchantPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/merchant");
    if (!res.ok) {
      setError("Failed to load merchant state");
      setLoading(false);
      return;
    }
    setData(await res.json());
    setLoading(false);
  }, []);

  const runExperiment = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/demo/run", {
      method: "POST",
      headers: apiJsonHeaders,
      body: JSON.stringify({ count: 100, phase: "full" }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || "Experiment failed");
      setLoading(false);
      return;
    }
    await refresh();
  }, [refresh]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  return (
    <SiteShell>
      <SiteNav />
      <main className="page-shell flex-1 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="kicker">Merchant console</p>
            <h1 className="display mt-1 text-4xl text-balance">
              {data?.merchant.name ?? "Loading…"}
            </h1>
            <p className="mt-2 text-[var(--muted)] text-pretty">
              Phase: {data?.merchant.demo_phase ?? "—"} · Score{" "}
              <span className="tabular-nums">
                {data?.merchant.ai_commerce_score ?? "—"}/100
              </span>
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-soft" onClick={refresh}>
              Refresh
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={runExperiment}
              disabled={loading}
              aria-busy={loading}
            >
              {loading ? "Running…" : "Run BuyBound Experiment"}
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-4 text-sm text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}

        {loading && !data ? (
          <div
            className="mt-8 grid gap-3 sm:grid-cols-3"
            aria-busy="true"
            aria-live="polite"
          >
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-24" aria-hidden />
            ))}
            <p className="sr-only">Loading merchant state</p>
          </div>
        ) : data ? (
          <div className="mt-8 space-y-6">
            {data.growth_report &&
              data.growth_report.buyer_opportunities > 0 && (
                <>
                  <CommerceGrowthReportCard report={data.growth_report} />
                  <div className="grid gap-6 lg:grid-cols-2">
                    <LostOpportunityCard report={data.growth_report} />
                    {data.growth_report.impact && (
                      <ImpactFinaleCard report={data.growth_report} />
                    )}
                  </div>
                </>
              )}

            <KpiStrip kpis={data.kpis} />

            <div className="grid gap-6 lg:grid-cols-2">
              <FunnelStats kpis={data.kpis} />
              <LossBreakdown breakdown={data.kpis.loss_breakdown} />
            </div>

            <IntentPlayground />

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="surface rounded-2xl p-5">
                <h3 className="display text-xl">What should I fix?</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Priority actions from the growth agent
                </p>
                <div className="mt-4 space-y-3">
                  {data.recent_optimizations.slice(0, 6).map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="chip !cursor-default">{o.agent}</span>
                        <span className="chip !cursor-default">{o.action}</span>
                        <span className={policyChip(o.policy_result)}>
                          {o.policy_result}
                        </span>
                        {o.executed && (
                          <span className="chip chip-ok !cursor-default">
                            executed
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm text-pretty">{o.reason}</p>
                      <p className="mt-1 text-xs text-[var(--muted)] text-pretty">
                        {o.policy_reason}
                      </p>
                      {o.proposed_discount !== undefined && (
                        <p className="mt-1 text-xs tabular-nums">
                          Discount: ₹{o.proposed_discount}
                        </p>
                      )}
                    </div>
                  ))}
                  {data.recent_optimizations.length === 0 && (
                    <p className="text-sm text-[var(--muted)]">
                      Run the Live Demo to generate optimizations.
                    </p>
                  )}
                </div>
              </div>

              <div className="surface rounded-2xl p-5">
                <h3 className="display text-xl">Merchant Policy</h3>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--muted)]">Max discount</dt>
                    <dd className="font-semibold tabular-nums">
                      ₹{data.merchant.policy.max_discount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--muted)]">Approval above</dt>
                    <dd className="font-semibold tabular-nums">
                      ₹{data.merchant.policy.approval_required_above}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--muted)]">Max order</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatInr(data.merchant.policy.max_order_value)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--muted)]">Campaign budget</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatInr(data.merchant.policy.max_campaign_budget)}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {data.merchant.policy.allowed_actions.map((a) => (
                    <span key={a} className="chip !cursor-default">
                      {a}
                    </span>
                  ))}
                </div>

                <h4 className="mt-6 text-sm font-semibold">
                  Active offers & bundles
                </h4>
                <ul className="mt-2 space-y-2 text-sm">
                  {data.offers
                    .filter((o) => o.active)
                    .map((o, i) => (
                      <li key={i} className="text-[var(--muted)]">
                        Offer −₹{o.discount} on {o.product_id}
                      </li>
                    ))}
                  {data.bundles
                    .filter((b) => b.active)
                    .map((b, i) => (
                      <li key={`b-${i}`} className="text-[var(--muted)]">
                        {b.name} (−₹{b.discount})
                      </li>
                    ))}
                  {data.offers.length === 0 && data.bundles.length === 0 && (
                    <li className="text-[var(--muted)]">None yet</li>
                  )}
                </ul>
              </div>
            </div>

            <div className="surface rounded-2xl p-5">
              <h3 className="display text-xl">ML stack</h3>
              <p className="mt-1 text-sm text-[var(--muted)] text-pretty">
                Pretrained retrieval for AI buyer ↔ product matching. Phase 2:
                bring your real transactions to train customer reactivation
                propensity.
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Service</dt>
                  <dd className="font-semibold">
                    {data.ml?.ok
                      ? "online"
                      : "offline (heuristic fallback)"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Retrieval model</dt>
                  <dd className="max-w-[60%] truncate text-right font-semibold">
                    {String(data.ml?.model?.model_id ?? "—")}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Embedding dim</dt>
                  <dd className="font-semibold tabular-nums">
                    {data.ml?.model?.embedding_dim ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Reactivation model</dt>
                  <dd className="font-semibold">
                    {data.ml?.reactivation_loaded ||
                    data.ml?.model?.reactivation_model_loaded
                      ? "loaded"
                      : "not trained"}
                  </dd>
                </div>
                {data.ml?.model?.reactivation_metrics?.test_auc_roc != null && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--muted)]">Held-out AUC</dt>
                    <dd className="font-semibold tabular-nums">
                      {Number(
                        data.ml.model.reactivation_metrics.test_auc_roc
                      ).toFixed(3)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Training source</dt>
                  <dd className="max-w-[60%] truncate text-right font-semibold">
                    {data.ml?.model?.reactivation_metrics?.source ??
                      "UCI Online Retail II"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Catalog source</dt>
                  <dd className="font-semibold">
                    {data.catalog_source ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">SKUs</dt>
                  <dd className="font-semibold tabular-nums">
                    {data.products.length}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="surface rounded-2xl p-5">
              <h3 className="display text-xl">Catalog (Knowledge Graph)</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="console-table min-w-[640px]">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Price</th>
                      <th>Delivery</th>
                      <th>Stock</th>
                      <th>AI Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.products.map((p) => (
                      <tr
                        key={p.id}
                        className="transition-colors hover:bg-[var(--canvas)]"
                      >
                        <td>
                          <div className="font-medium">{p.name}</div>
                          <div className="text-xs text-[var(--muted)]">
                            {p.id}
                          </div>
                        </td>
                        <td className="tabular-nums">{formatInr(p.price)}</td>
                        <td>
                          {p.delivery_days === null ? (
                            <span className="text-[var(--danger)]">Missing</span>
                          ) : (
                            `${p.delivery_days}d`
                          )}
                        </td>
                        <td className="tabular-nums">{p.inventory}</td>
                        <td className="tabular-nums">{p.ai_score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <AuditTrail events={data.recent_audit} />
          </div>
        ) : null}
      </main>
      <SiteFooter />
    </SiteShell>
  );
}

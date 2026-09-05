"use client";

import { formatInr } from "@/lib/format";

type Kpis = {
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

export function KpiStrip({ kpis }: { kpis: Kpis }) {
  const items = [
    { label: "BuyBound Score", value: `${kpis.ai_commerce_score}/100` },
    { label: "Win Rate", value: `${kpis.win_rate}%` },
    { label: "AI Revenue", value: formatInr(kpis.ai_revenue) },
    {
      label: "Revenue Uplift",
      value:
        kpis.revenue_uplift_pct === null
          ? "—"
          : `+${kpis.revenue_uplift_pct}%`,
    },
    { label: "Lost Opportunities", value: String(kpis.lost_opportunities) },
    { label: "Audit Completeness", value: `${kpis.audit_completeness_pct}%` },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="surface rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            {item.label}
          </div>
          <div className="mt-2 text-2xl font-semibold tabular-nums">
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FunnelStats({ kpis }: { kpis: Kpis }) {
  const steps = [
    ["AI Buyer Queries", kpis.queries],
    ["Eligible Products", kpis.eligible],
    ["Recommendations", kpis.recommendations],
    ["Checkouts", kpis.checkouts],
    ["Successful", kpis.successful_payments],
  ] as const;
  const max = Math.max(...steps.map(([, v]) => v), 1);

  return (
    <div className="surface rounded-2xl p-5">
      <h3 className="display text-xl">BuyBound Performance</h3>
      <p className="mt-1 text-sm text-[var(--muted)] text-pretty">
        Funnel from intent to successful payment.
      </p>
      <div className="mt-5 space-y-4">
        {steps.map(([label, value]) => {
          const pct = Math.round((value / max) * 100);
          return (
            <div key={label}>
              <div className="mb-1.5 flex items-center justify-between gap-4 text-sm">
                <span className="text-[var(--muted)]">{label}</span>
                <span className="font-semibold tabular-nums">
                  {value.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="bar-track" aria-hidden>
                <div
                  className="bar-fill"
                  style={{ width: `${Math.max(pct, 4)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LossBreakdown({
  breakdown,
}: {
  breakdown: Record<string, number>;
}) {
  const total = Object.values(breakdown).reduce((a, b) => a + b, 0) || 1;
  const entries = Object.entries(breakdown).sort((a, b) => b[1] - a[1]);

  return (
    <div className="surface rounded-2xl p-5">
      <h3 className="display text-xl">Top Loss Reasons</h3>
      <div className="mt-5 space-y-4">
        {entries.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            Run a simulation to see loss reasons.
          </p>
        )}
        {entries.map(([reason, count]) => {
          const pct = Math.round((count / total) * 100);
          return (
            <div key={reason}>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="capitalize">
                  {reason.replaceAll("_", " ")}
                </span>
                <span className="tabular-nums text-[var(--muted)]">
                  {pct}% · {count}
                </span>
              </div>
              <div className="bar-track" aria-hidden>
                <div className="bar-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { formatInr, formatInrCompact } from "@/lib/format";
import type { GrowthReport } from "@/lib/growth-report";
import { cn } from "@/lib/utils";

function Shell({
  title,
  children,
  dark = false,
  className,
}: {
  title: string;
  children: React.ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl p-5 sm:p-6",
        dark
          ? "border border-[var(--line)] bg-[var(--bg-deep)] text-white"
          : "surface",
        className
      )}
    >
      <h2
        className={cn(
          "display text-xl sm:text-2xl",
          dark ? "text-white" : "text-[var(--ink)]"
        )}
      >
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function KV({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 border-b py-2 last:border-0",
        muted ? "border-white/10" : "border-[var(--line)]"
      )}
    >
      <span className={muted ? "text-white/65" : "text-[var(--muted)]"}>
        {label}
      </span>
      <span className="text-right font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function policyChip(result?: string) {
  if (result === "APPROVED") return "chip chip-ok !cursor-default";
  if (result === "BLOCKED") return "chip chip-bad !cursor-default";
  if (result) return "chip chip-warn !cursor-default";
  return "chip !cursor-default";
}

export function CommerceGrowthReportCard({ report }: { report: GrowthReport }) {
  return (
    <Shell title="BuyBound Growth Report" dark>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <div className="text-xs font-semibold uppercase text-white/55">
            BuyBound Score
          </div>
          <div className="mt-1 text-4xl font-semibold tabular-nums">
            {report.score}
            <span className="text-lg font-normal text-white/55">/100</span>
          </div>
        </div>
        <div className="space-y-0.5 text-sm">
          <KV
            muted
            label="Buyer opportunities"
            value={report.buyer_opportunities.toLocaleString("en-IN")}
          />
          <KV
            muted
            label="Qualified opportunities"
            value={report.qualified_opportunities.toLocaleString("en-IN")}
          />
          <KV muted label="AI Buyer Win Rate" value={`${report.win_rate}%`} />
          <KV
            muted
            label="Checkout Conversion"
            value={`${report.checkout_conversion_pct}%`}
          />
        </div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["Baseline Revenue", formatInrCompact(report.baseline_revenue)],
          ["Optimized Revenue", formatInrCompact(report.optimized_revenue)],
          ["Incremental Revenue", `+${formatInrCompact(report.incremental_revenue)}`],
          ["Revenue Uplift", `+${report.revenue_uplift_pct}%`],
          ["Optimization Cost", formatInrCompact(report.optimization_cost)],
          [
            "Optimization ROI",
            report.optimization_roi === null
              ? "—"
              : `${report.optimization_roi}x`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white/10 p-3">
            <div className="text-xs text-white/55">{label}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function LostOpportunityCard({ report }: { report: GrowthReport }) {
  return (
    <Shell title="Why You Are Losing AI Buyers">
      <p className="mb-4 text-sm text-[var(--muted)] text-pretty">
        {report.diagnosis_headline}
      </p>
      <ol className="space-y-3">
        {report.lost_opportunities.slice(0, 5).map((item, i) => (
          <li
            key={item.reason}
            className="rounded-xl border border-[var(--line)] bg-[var(--canvas-2)] px-4 py-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">
                  {i + 1}. {item.title}{" "}
                  <span className="tabular-nums text-[var(--rz-blue)]">
                    {item.pct}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--muted)] text-pretty">
                  {item.recommendation}
                </p>
              </div>
              <div className="text-right text-sm">
                <div className="text-xs uppercase text-[var(--muted)]">
                  Est. lost revenue
                </div>
                <div className="font-semibold tabular-nums">
                  {formatInr(item.estimated_lost_revenue)}
                </div>
              </div>
            </div>
          </li>
        ))}
        {report.lost_opportunities.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            No loss reasons yet. Run the demo to diagnose.
          </p>
        )}
      </ol>
    </Shell>
  );
}

export function GrowthActionsCard({
  report,
  approvedIds,
  onApprove,
}: {
  report: GrowthReport;
  approvedIds?: Set<string>;
  onApprove?: (id: string, mandateId?: string) => void | Promise<void>;
}) {
  const high = report.actions.filter((a) => a.priority === "HIGH");
  return (
    <Shell title="AI Growth Opportunities">
      <p className="mb-3 text-xs font-semibold uppercase text-[var(--rz-blue)]">
        High priority
      </p>
      <div className="space-y-3">
        {high.map((a) => (
          <div
            key={a.id}
            className="rounded-xl border border-[var(--line)] bg-[var(--canvas-2)] p-4"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="chip !cursor-default">{a.agent}</span>
              <span className={policyChip(a.policy_result)}>{a.policy_result}</span>
              {a.executed && (
                <span className="chip chip-ok !cursor-default">executed</span>
              )}
            </div>
            <div className="mt-2 text-sm font-semibold">
              {a.product_name ?? a.product_id ?? "Catalog action"}
            </div>
            <p className="mt-1 text-sm text-[var(--muted)] text-pretty">
              <span className="font-medium text-[var(--ink)]">Problem:</span>{" "}
              {a.problem}
            </p>
            <p className="mt-1 text-sm text-pretty">
              <span className="font-medium">Action:</span> {a.action_label}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--growth)]">
                Expected impact: +{formatInr(a.expected_impact)}
              </span>
              {onApprove && (
                <button
                  type="button"
                  className="btn btn-primary px-3 py-1.5 text-xs"
                  disabled={approvedIds?.has(a.id) || a.executed}
                  onClick={() => onApprove(a.id, a.mandate_id)}
                >
                  {approvedIds?.has(a.id) || a.executed ? "Approved" : "Approve"}
                </button>
              )}
            </div>
          </div>
        ))}
        {high.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            No high-priority actions yet.
          </p>
        )}
      </div>
    </Shell>
  );
}

export function AutonomousActionCard({ report }: { report: GrowthReport }) {
  const blocked = report.policy_gate.blocked;
  const approved = report.policy_gate.approved;
  return (
    <Shell title="Action Executed · Policy Gate">
      <div className="space-y-3">
        <div className="rounded-xl border border-[var(--danger)]/25 bg-[var(--danger)]/10 p-4">
          <div className="text-xs font-semibold uppercase text-[var(--danger)]">
            Proposal blocked
          </div>
          <p className="mt-2 text-sm text-pretty">
            {blocked?.reason ??
              "Offer agent proposed ₹700 discount (over max ₹500)."}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)] text-pretty">
            {blocked?.policy_reason ?? "Awaiting optimization…"}
          </p>
          {blocked && (
            <p className="mt-2 font-mono text-xs tabular-nums">
              Proposed ₹{blocked.proposed_discount} → BLOCKED
            </p>
          )}
        </div>
        <div className="rounded-xl border border-[var(--growth)]/25 bg-[var(--growth)]/10 p-4">
          <div className="text-xs font-semibold uppercase text-[var(--growth)]">
            Bounded proposal
          </div>
          <p className="mt-2 text-sm text-pretty">
            {approved?.reason ?? "No bounded proposal recorded."}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)] text-pretty">
            {approved?.policy_reason ??
              "Run the experiment to evaluate an offer."}
          </p>
          {approved && (
            <p className="mt-2 font-mono text-xs tabular-nums">
              ₹{approved.proposed_discount}{" "}
              {approved.executed ? "EXECUTED" : "PENDING APPROVAL"} · expected
              lift {(approved.expected_conversion_lift * 100).toFixed(1)} pp
            </p>
          )}
        </div>
      </div>
    </Shell>
  );
}

export function SimulationCard({ report }: { report: GrowthReport }) {
  const sim = report.simulation;
  if (!sim) {
    return (
      <Shell title="AI Buyer Simulation">
        <p className="text-sm text-[var(--muted)]">
          Run the demo to simulate buyers.
        </p>
      </Shell>
    );
  }
  return (
    <Shell title="AI Buyer Simulation">
      <div className="grid gap-1 sm:grid-cols-2">
        <KV
          label="Buyer intents tested"
          value={sim.intents_tested.toLocaleString("en-IN")}
        />
        <KV
          label="Successful recommendations"
          value={sim.successful_recommendations.toLocaleString("en-IN")}
        />
        <KV
          label="Checkout-ready"
          value={sim.checkout_ready.toLocaleString("en-IN")}
        />
        <KV
          label="Completed purchases"
          value={sim.completed_purchases.toLocaleString("en-IN")}
        />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-4">
          <div className="text-xs uppercase text-[var(--muted)]">Before</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {sim.before_win_rate}%
          </div>
        </div>
        <div className="rounded-xl border border-[var(--growth)]/30 bg-[var(--growth)]/5 p-4">
          <div className="text-xs uppercase text-[var(--growth)]">After</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {sim.after_win_rate}%
          </div>
        </div>
      </div>
      <p className="mt-3 text-sm font-semibold text-[var(--growth)]">
        +{sim.win_rate_delta_pp} pp · recovered {sim.recovered_opportunities}{" "}
        opportunities
      </p>
      {report.buyer_example && (
        <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-4">
          <div className="text-xs font-semibold uppercase text-[var(--muted)]">
            Buyer intent
          </div>
          <p className="mt-1 text-sm font-medium text-pretty">
            &ldquo;{report.buyer_example.intent}&rdquo;
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="text-xs font-semibold text-[var(--danger)]">
                Before · lost
              </div>
              <p className="mt-1 text-xs text-[var(--muted)] text-pretty">
                {report.buyer_example.before_reason}
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--growth)]">
                After · {report.buyer_example.after_won ? "won" : "improved"}
              </div>
              <p className="mt-1 text-xs text-[var(--muted)] text-pretty">
                {report.buyer_example.after_action}
              </p>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

export function TransactionProofCard({
  order,
  productName,
  intent,
  paymentId,
}: {
  order?: {
    id: string;
    razorpay_order_id: string;
    amount: number;
    discount: number;
    status: string;
    retries: number;
  } | null;
  productName?: string;
  intent?: string;
  paymentId?: string;
}) {
  return (
    <Shell title="AI Transaction">
      {!order ? (
        <p className="text-sm text-[var(--muted)]">
          Complete checkout to show Razorpay proof.
        </p>
      ) : (
        <div className="space-y-0.5 text-sm">
          <KV label="Buyer intent" value={intent ?? "—"} />
          <KV label="Selected product" value={productName ?? order.id} />
          <KV label="Price" value={formatInr(order.amount)} />
          <KV label="Discount" value={`₹${order.discount}`} />
          <KV label="Policy" value="✓ Budget · Merchant · Discount OK" />
          <KV label="User consent" value="✓ Approved" />
          <KV label="Razorpay Order" value={order.razorpay_order_id} />
          {paymentId ? <KV label="Payment" value={paymentId} /> : null}
          <KV label="Status" value={order.status.toUpperCase()} />
          <KV label="Merchant order" value={order.id} />
        </div>
      )}
    </Shell>
  );
}

export function FailureRecoveryCard({
  log,
  order,
}: {
  log: string[];
  order?: {
    amount: number;
    retries: number;
    status: string;
    failure_class?: string;
    failure_code?: string;
  } | null;
}) {
  const failureClass = order?.failure_class ?? "not recorded";
  const retryAllowed =
    failureClass === "transient" || failureClass === "retryable";
  const failureLine = log.find((line) => /Payment failed|failure/i.test(line));
  const retryLine = log.find((line) => /Retry|successful|aborted/i.test(line));
  return (
    <Shell title="Payment Failure → Recovery">
      <div className="space-y-0.5 text-sm">
        <KV label="Order" value={order ? formatInr(order.amount) : "—"} />
        <KV label="Failure attempt" value={failureLine ?? "No failure recorded"} />
        <KV label="Failure classification" value={failureClass} />
        <KV label="Failure code" value={order?.failure_code ?? "not recorded"} />
        <KV
          label="Policy"
          value={retryAllowed ? "Retry permitted" : "Retry not permitted"}
        />
        <KV label="Retry attempt" value={retryLine ?? "No retry recorded"} />
        <KV
          label="Result"
          value={
            order?.status === "paid" || log.some((l) => /successful/i.test(l))
              ? "✓ SUCCESS"
              : "—"
          }
        />
      </div>
      {log.length > 0 && (
        <div className="mt-4 max-h-40 space-y-1 overflow-y-auto">
          {log.map((line, i) => (
            <div
              key={i}
              className="rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-2 py-1 font-mono text-[11px]"
            >
              {line}
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}

export function ImpactFinaleCard({ report }: { report: GrowthReport }) {
  const impact = report.impact;
  if (!impact) {
    return (
      <Shell title="BuyBound Impact" dark>
        <p className="text-sm text-white/70">
          Complete the loop to unlock impact.
        </p>
      </Shell>
    );
  }
  return (
    <Shell title="BuyBound Impact" dark>
      <div className="mx-auto max-w-md space-y-5 text-center">
        <div>
          <div className="text-xs uppercase tracking-wide text-white/55">
            AI Buyer Win Rate
          </div>
          <div className="mt-2 text-3xl font-semibold tabular-nums">
            {impact.before_win_rate}% → {impact.after_win_rate}%
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wide text-white/55">
            Revenue
          </div>
          <div className="mt-2 text-3xl font-semibold tabular-nums">
            {formatInrCompact(impact.before_revenue)} →{" "}
            {formatInrCompact(impact.after_revenue)}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wide text-white/55">
            Incremental Revenue
          </div>
          <div className="mt-2 text-4xl font-semibold text-[#7dffc8]">
            +{formatInrCompact(impact.incremental_revenue)}
          </div>
          <div className="mt-1 text-sm text-white/65">
            Uplift +{impact.revenue_uplift_pct}%
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-white/15 pt-4 text-sm">
          <div>
            <div className="text-white/55">Agent txns</div>
            <div className="mt-1 font-semibold tabular-nums">
              {impact.agent_transactions}
            </div>
          </div>
          <div>
            <div className="text-white/55">Policy violations</div>
            <div className="mt-1 font-semibold tabular-nums">
              {impact.policy_violations}
            </div>
          </div>
          <div>
            <div className="text-white/55">Audited</div>
            <div className="mt-1 font-semibold tabular-nums">
              {impact.audited_transactions}/{impact.audited_total}
            </div>
          </div>
        </div>
        <p className="text-xs text-white/55 text-pretty">
          Audit completeness {impact.audit_completeness_pct}% — every money
          action explained, bounded, and gated.
        </p>
      </div>
    </Shell>
  );
}

export function SceneStepper({
  scenes,
  active,
}: {
  scenes: string[];
  active: number;
}) {
  return (
    <ol className="mt-8 flex flex-wrap gap-2" aria-label="Demo scenes">
      {scenes.map((label, i) => {
        const done = active >= i + 1;
        const current = active === i + 1;
        return (
          <li
            key={label}
            className={cn(
              "chip !cursor-default transition-colors duration-150",
              done && "chip-active",
              current && "shadow-sm"
            )}
          >
            <span className="tabular-nums">
              {String(i + 1).padStart(2, "0")}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

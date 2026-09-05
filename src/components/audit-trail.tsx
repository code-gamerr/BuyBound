"use client";

import { cn } from "@/lib/utils";

type AuditEvent = {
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
  mandate_id?: string;
  model_version?: string;
  event_hash?: string;
  prev_hash?: string;
};

function policyClass(result?: string) {
  if (result === "APPROVED") return "chip chip-ok !cursor-default";
  if (result === "BLOCKED") return "chip chip-bad !cursor-default";
  if (result) return "chip chip-warn !cursor-default";
  return "chip !cursor-default";
}

export function AuditTrail({ events }: { events: AuditEvent[] }) {
  return (
    <div className="surface rounded-2xl p-5">
      <h3 className="display text-xl">Audit Ledger</h3>
      <p className="mt-1 text-sm text-[var(--muted)] text-pretty">
        Every money action: explainable, bounded, gated.
      </p>
      <div className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {events.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            No audit events yet. Run the demo to populate the ledger.
          </p>
        )}
        {events.map((e) => (
          <article
            key={e.id}
            className="rounded-xl border border-[var(--line)] bg-[var(--canvas)] px-3 py-2.5"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <time dateTime={e.timestamp}>
                {new Date(e.timestamp).toLocaleTimeString()}
              </time>
              <span className="chip !cursor-default">{e.agent_id}</span>
              <span className="font-medium text-[var(--ink)]">{e.event_type}</span>
              {e.policy_result ? (
                <span className={policyClass(e.policy_result)}>
                  {e.policy_result}
                </span>
              ) : null}
            </div>
            {e.reason ? (
              <p className="mt-1 text-sm text-pretty">{e.reason}</p>
            ) : null}
            <div className="mt-1 flex flex-wrap gap-3 text-xs text-[var(--muted)]">
              {e.discount !== undefined && (
                <span className="tabular-nums">discount ₹{e.discount}</span>
              )}
              {e.order_id && <span>order {e.order_id}</span>}
              {e.payment_status && <span>payment {e.payment_status}</span>}
              {e.failure_reason && <span>fail: {e.failure_reason}</span>}
              {e.final_result && <span>→ {e.final_result}</span>}
              {e.mandate_id && <span>mandate {e.mandate_id}</span>}
              {e.model_version && <span>model {e.model_version}</span>}
            </div>
            {e.event_hash ? (
              <p
                className={cn(
                  "mt-1 break-all font-mono text-[10px] text-[var(--muted)]"
                )}
              >
                hash {e.event_hash}
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}

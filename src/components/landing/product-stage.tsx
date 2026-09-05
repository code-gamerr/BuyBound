"use client";

import { CountUp, Reveal } from "@/components/landing/motion";
import { BorderBeam } from "@/components/ui/border-beam";
import { HoverTip } from "@/components/ui/hover-fx";
import { cn } from "@/lib/utils";

const LOSSES = [
  ["Missing delivery ETA", 42, "Agents need a reliable ETA to clear eligibility."],
  ["Price above peer set", 28, "Offer agent can propose a bounded discount."],
  ["Thin attributes", 19, "Catalog enrichment lifts match quality."],
] as const;

const TRAIL = [
  ["Intent", "wireless ANC headphones", "Buyer query that entered the loop"],
  ["Order", "order_demo_…", "Razorpay order id (demo or live test)"],
  ["Payment", "fail → retry → paid", "Forced failure then policy retry"],
  ["Audit", "hash-chained", "Every money action is ledgered"],
] as const;

export function ProductStage({ className }: { className?: string }) {
  return (
    <Reveal className={cn("w-full", className)}>
      <div className="window relative transition-shadow duration-300 ease-out hover:shadow-[0_0_0_1px_rgba(42,103,255,0.15),0_16px_48px_rgba(0,0,0,0.4)]">
        <BorderBeam
          size={120}
          duration={8}
          colorFrom="#2A67FF"
          colorTo="#93B4FF"
          borderWidth={1.5}
        />
        <BorderBeam
          size={90}
          duration={8}
          delay={4}
          reverse
          colorFrom="#34D399"
          colorTo="#2A67FF"
          borderWidth={1}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <div>
            <p className="text-xs font-semibold text-[var(--muted)]">
              Growth console
            </p>
            <p className="mt-0.5 text-sm font-medium">
              Closed-loop run · demo merchant
            </p>
          </div>
          <HoverTip content="Demo settlement path completed after policy retry">
            <span className="inline-flex cursor-help items-center gap-1.5 text-xs font-semibold text-[var(--growth)]">
              <span className="status-dot" />
              Settled
            </span>
          </HoverTip>
        </div>

        <div className="grid lg:grid-cols-[1.05fr_1.2fr_0.95fr]">
          <div className="border-b border-[var(--line)] p-4 sm:p-5 lg:border-b-0 lg:border-r">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
              Lost opportunities
            </p>
            <ul className="mt-3 space-y-1">
              {LOSSES.map(([label, loss, tip]) => (
                <li key={label}>
                  <HoverTip content={tip} side="bottom">
                    <button
                      type="button"
                      className="row-hover flex w-full cursor-help items-center justify-between gap-3 py-2 text-left text-sm"
                    >
                      <span className="text-[var(--muted)]">{label}</span>
                      <span className="font-semibold tabular-nums text-[var(--danger)]">
                        ₹<CountUp value={loss} />k
                      </span>
                    </button>
                  </HoverTip>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-b border-[var(--line)] p-4 sm:p-5 lg:border-b-0 lg:border-r">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
              After optimize
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat
                label="Win rate"
                tip="Simulator win rate after closed-loop optimize"
                value={<CountUp value={41} suffix="%" />}
              />
              <Stat
                label="Uplift"
                tip="Relative uplift vs before metrics in /demo"
                value={
                  <>
                    +
                    <CountUp value={38} suffix="%" />
                  </>
                }
              />
              <Stat label="ROI" tip="Simulated return on agent actions" value="4.2×" />
            </div>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                <HoverTip content="Over max_discount — blocked at the policy gate">
                  <span className="cursor-help font-semibold text-[var(--danger)] line-through decoration-1">
                    ₹700
                  </span>
                </HoverTip>
                <span className="text-white/25">blocked</span>
                <span className="text-white/25">→</span>
                <HoverTip content="In-bounds after mandate consent">
                  <span className="cursor-help font-semibold text-[var(--growth)]">
                    ₹350
                  </span>
                </HoverTip>
                <span className="text-white/25">approved</span>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)] text-pretty">
                Agents propose. Policy decides. Mandate unlocks settlement.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
              Checkout trail
            </p>
            <dl className="mt-3 space-y-0.5 text-sm">
              {TRAIL.map(([k, v, tip]) => (
                <HoverTip key={k} content={tip} side="top">
                  <div className="row-hover flex cursor-help justify-between gap-3 py-2">
                    <dt className="text-[var(--muted)]">{k}</dt>
                    <dd className="truncate text-right font-medium">{v}</dd>
                  </div>
                </HoverTip>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </Reveal>
  );
}

function Stat({
  label,
  value,
  tip,
}: {
  label: string;
  value: React.ReactNode;
  tip: string;
}) {
  return (
    <HoverTip content={tip} side="top">
      <div className="hover-lift cursor-help rounded-xl border border-transparent px-2 py-2 hover:border-white/10 hover:bg-black/20">
        <p className="text-[11px] text-[var(--muted)]">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      </div>
    </HoverTip>
  );
}

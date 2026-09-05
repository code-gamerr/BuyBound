"use client";

import { ArrowUpRight } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter, SiteShell } from "@/components/site-footer";
import { BlurFade } from "@/components/ui/blur-fade";
import { BorderBeam } from "@/components/ui/border-beam";
import { ShimmerCta } from "@/components/ui/shimmer-button";
import { BackgroundBeams } from "@/components/ui/background-beams";

const RULES = [
  ["Models propose. Policy decides.", "Discounts, orders, retries, and spend never take LLM output as the final gate."],
  ["Mandate before spend", "Bounded actions wait on explicit mandate approve."],
  ["Every money action audits", "Agent, intent, product, policy, order/payment ids, failure + retry — hash-chained."],
  ["Graceful failure is required", "Timeout → classify → retry or abort."],
  ["Demo mirrors live gates", "Without Razorpay keys, demo mode keeps the same contract."],
  ["No production uplift fiction", "Impact numbers come from the simulator and /demo only."],
] as const;

export default function GovernancePage() {
  return (
    <SiteShell>
      <SiteNav />
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--line)]">
          <BackgroundBeams className="opacity-40" />
          <div className="page-shell relative py-16 lg:py-20">
            <BlurFade>
              <p className="kicker">Governance</p>
              <h1 className="display mt-4 max-w-3xl text-5xl text-balance sm:text-6xl">
                Explainable. Bounded.{" "}
                <span className="em">Gated</span>.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-[var(--muted)] text-pretty">
                Deterministic policy, mandate consent, and a full audit trail
                for every rupee.
              </p>
            </BlurFade>
          </div>
        </section>

        <section className="page-shell py-10 sm:py-12">
          <ol className="scene-list m-0 p-0">
            {RULES.map(([title, body], i) => (
              <BlurFade key={title} delay={0.03 * i}>
                <li>
                  <span className="tabular-nums text-sm font-semibold text-[var(--rz-blue)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h2 className="text-xl font-medium">{title}</h2>
                    <p className="mt-1.5 text-[var(--muted)] text-pretty">{body}</p>
                  </div>
                </li>
              </BlurFade>
            ))}
          </ol>

          <BlurFade delay={0.15}>
            <div className="ledger relative mt-12 overflow-hidden rounded-2xl">
              <BorderBeam
                size={100}
                duration={7}
                colorFrom="#F87171"
                colorTo="#34D399"
              />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--danger)]">
                  Blocked
                </p>
                <p className="display mt-3 text-5xl tabular-nums">₹700</p>
                <p className="mt-2 text-sm text-[var(--muted)]">Over max_discount</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--growth)]">
                  Approved
                </p>
                <p className="display mt-3 text-5xl tabular-nums text-[var(--growth)]">
                  ₹350
                </p>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  After mandate consent
                </p>
              </div>
            </div>
          </BlurFade>

          <BlurFade delay={0.2}>
            <ShimmerCta href="/demo" className="mt-10">
              Watch on live demo
              <ArrowUpRight className="size-4" aria-hidden />
            </ShimmerCta>
          </BlurFade>
        </section>
      </main>
      <SiteFooter />
    </SiteShell>
  );
}

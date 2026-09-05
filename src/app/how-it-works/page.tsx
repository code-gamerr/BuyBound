"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter, SiteShell } from "@/components/site-footer";
import { BlurFade } from "@/components/ui/blur-fade";
import { BackgroundBeams } from "@/components/ui/background-beams";
import { ShimmerCta } from "@/components/ui/shimmer-button";
import { DotPattern } from "@/components/ui/dot-pattern";

const STEPS = [
  ["Intent in", "Buyer intents describe category, constraints, and willingness to pay."],
  ["Knowledge + catalog", "Thin attributes surface as loss reasons before money moves."],
  ["Diagnose losses", "Delivery, price, attribute, and match failures — ranked by lost revenue."],
  ["Agent proposals", "Pricing, Offer, and Upsell emit candidates. They never write money state."],
  ["Policy + mandate", "Deterministic bounds. Mandates capture consent before spend."],
  ["Razorpay + recover", "Settle or fail. Transient failures retry; others abort — all audited."],
] as const;

export default function HowItWorksPage() {
  return (
    <SiteShell>
      <SiteNav />
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--line)]">
          <BackgroundBeams className="opacity-50" />
          <DotPattern className="opacity-30" />
          <div className="page-shell relative py-16 lg:py-20">
            <BlurFade>
              <p className="kicker">How it works</p>
              <h1 className="display mt-4 max-w-3xl text-5xl text-balance sm:text-6xl">
                From AI intent to audited{" "}
                <span className="em">settlement</span>
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-[var(--muted)] text-pretty">
                The same loop judges see on `/demo` — engineered for agent
                commerce, not chatbot theatre.
              </p>
            </BlurFade>
          </div>
        </section>
        <section className="page-shell py-10 sm:py-12">
          <ol className="scene-list m-0 p-0">
            {STEPS.map(([title, body], i) => (
              <BlurFade key={title} delay={0.04 * i}>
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
          <BlurFade delay={0.2}>
            <ShimmerCta href="/demo" className="mt-10">
              Run live demo
              <ArrowUpRight className="size-4" aria-hidden />
            </ShimmerCta>
          </BlurFade>
        </section>
      </main>
      <SiteFooter />
    </SiteShell>
  );
}

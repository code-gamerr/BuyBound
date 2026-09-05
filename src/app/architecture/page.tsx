"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter, SiteShell } from "@/components/site-footer";
import { BlurFade } from "@/components/ui/blur-fade";
import { ShimmerCta } from "@/components/ui/shimmer-button";
import { BackgroundBeams } from "@/components/ui/background-beams";
import { Spotlight } from "@/components/ui/spotlight";

const MODULES = [
  ["Deterministic policy engine", "max_discount, max_order_value, campaign budget, allowed_actions."],
  ["Three growth agents", "Pricing, Offer, Upsell — proposals only, never direct spend."],
  ["Audit completeness", "Every money action hash-chained with failure + retry."],
  ["Razorpay settlement", "Orders API + signature verification. Demo mirrors live gates."],
] as const;

export default function ArchitecturePage() {
  return (
    <SiteShell>
      <SiteNav />
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-[var(--line)]">
          <BackgroundBeams className="opacity-40" />
          <div className="page-shell relative py-16 lg:py-20">
            <BlurFade>
              <p className="kicker">Architecture</p>
              <h1 className="display mt-4 max-w-3xl text-5xl text-balance sm:text-6xl">
                Core loop &{" "}
                <span className="em">modules</span>
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-[var(--muted)] text-pretty">
                Simulate → Diagnose → Optimize → Transact → Measure → Learn.
              </p>
            </BlurFade>
          </div>
        </section>
        <section className="page-shell py-10 sm:py-12">
          <div className="grid gap-4 sm:grid-cols-2">
            {MODULES.map(([title, body], i) => (
              <BlurFade key={title} delay={0.05 * i}>
                <Spotlight className="h-full rounded-2xl">
                  <div className="surface h-full rounded-2xl p-5">
                    <h2 className="text-xl font-medium">{title}</h2>
                    <p className="mt-2 text-sm text-[var(--muted)] text-pretty">
                      {body}
                    </p>
                  </div>
                </Spotlight>
              </BlurFade>
            ))}
          </div>
          <BlurFade delay={0.2}>
            <div className="mt-10 flex flex-wrap gap-3">
              <ShimmerCta href="/demo">
                Run live demo
                <ArrowUpRight className="size-4" aria-hidden />
              </ShimmerCta>
              <Link href="/dashboard" className="btn btn-soft rounded-full">
                Dashboard
              </Link>
            </div>
          </BlurFade>
        </section>
      </main>
      <SiteFooter />
    </SiteShell>
  );
}

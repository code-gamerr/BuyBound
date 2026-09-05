"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Shield,
  Zap,
  Scale,
  Receipt,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter, SiteShell } from "@/components/site-footer";
import { ProductStage } from "@/components/landing/product-stage";
import { CountUp } from "@/components/landing/motion";
import { BackgroundBeams } from "@/components/ui/background-beams";
import { DotPattern } from "@/components/ui/dot-pattern";
import { ShimmerCta } from "@/components/ui/shimmer-button";
import { BorderBeam } from "@/components/ui/border-beam";
import {
  Parallax,
  ScrollReveal,
  ScrollScale,
  ScrollStagger,
  ScrollStaggerItem,
} from "@/components/ui/scroll-fx";
import { HoverTip } from "@/components/ui/hover-fx";
import "@/components/ui/buybound-landing/styles.css";

const CAPS = [
  {
    n: "01",
    icon: Zap,
    title: "Simulate AI buyers",
    body: "Run realistic intents against eligibility, price, and delivery.",
    href: "/demo",
  },
  {
    n: "02",
    icon: Scale,
    title: "Name the rupees lost",
    body: "Delivery gaps, price, thin attributes — ranked by lost revenue.",
    href: "/how-it-works",
  },
  {
    n: "03",
    icon: Shield,
    title: "Gate every discount",
    body: "Agents propose. Policy and mandate decide. Never vibes.",
    href: "/governance",
  },
  {
    n: "04",
    icon: Receipt,
    title: "Settle on Razorpay",
    body: "Orders, signatures, forced-fail rehearsal, policy retry.",
    href: "/demo",
  },
] as const;

const STATS = [
  {
    label: "Win rate",
    tip: "Before → after closed-loop optimize (simulator)",
    value: (
      <>
        18→<CountUp value={41} suffix="%" />
      </>
    ),
  },
  {
    label: "Checkout",
    tip: "After failure-recovery path",
    value: (
      <>
        62→<CountUp value={89} suffix="%" />
      </>
    ),
  },
  {
    label: "Policy moment",
    tip: "₹700 blocked · ₹350 approved",
    value: "₹700→₹350",
  },
  {
    label: "LLM final gate",
    tip: "Models propose; policy decides",
    value: "Never",
  },
] as const;

const SCENES = [
  ["Before metrics", "Baseline win rate and checkout"],
  ["Loss diagnosis", "Delivery / price / attributes by ₹"],
  ["₹700 → ₹350", "Over-cap blocked; mandate unlock"],
  ["Razorpay order", "Test or demo mode create"],
  ["Failure → retry", "Forced timeout then recovery"],
  ["Uplift + audit", "Before/after + hash ledger"],
] as const;

export default function HomePage() {
  return (
    <SiteShell>
      <SiteNav />
      <main className="bb-landing flex-1">
        {/* HERO — brand first, full-bleed plane, stage as edge visual */}
        <section className="bb-hero" aria-label="BuyBound">
          <Parallax speed={40} className="pointer-events-none absolute inset-0">
            <BackgroundBeams />
            <DotPattern className="opacity-35" />
          </Parallax>

          <div className="page-shell bb-hero-copy">
            <ScrollReveal y={28} duration={0.7}>
              <p className="kicker">Razorpay AI Buildathon · Track 01</p>
              <h1 className="bb-brand display">
                Buy<span className="em">Bound</span>
              </h1>
              <p className="bb-tagline">
                Agents propose. Policy binds. Razorpay settles — so merchants{" "}
                <span className="em">win</span> the purchase, not just get found.
              </p>
              <div className="bb-cta-row">
                <ShimmerCta href="/demo">
                  Run live demo
                  <ArrowUpRight className="size-4" aria-hidden />
                </ShimmerCta>
                <Link href="/how-it-works" className="btn btn-soft rounded-full">
                  How it works
                </Link>
              </div>
            </ScrollReveal>
          </div>

          <div className="bb-stage-bleed">
            <div className="bb-stage-inner">
              <ScrollScale>
                <ProductStage />
              </ScrollScale>
            </div>
          </div>
        </section>

        {/* NEW: manifesto strip */}
        <section aria-label="Pitch">
          <div className="bb-manifesto">
            <div className="bb-manifesto-cell">
              <strong>Agents propose</strong>
              <span>Pricing · Offer · Upsell</span>
            </div>
            <div className="bb-manifesto-cell">
              <strong className="em" style={{ fontFamily: "var(--font-instrument)" }}>
                Policy binds
              </strong>
              <span>Deterministic gates + mandate</span>
            </div>
            <div className="bb-manifesto-cell">
              <strong>Razorpay settles</strong>
              <span>Order · signature · retry</span>
            </div>
          </div>
        </section>

        {/* Stats — oversized numbers */}
        <section className="page-shell py-14 sm:py-16">
          <ScrollReveal y={24}>
            <p className="kicker">Simulator outcomes</p>
            <div className="bb-stat-rail mt-8">
              {STATS.map((s) => (
                <HoverTip key={s.label} content={s.tip} side="bottom">
                  <div className="cursor-help">
                    <p className="bb-stat-value">{s.value}</p>
                    <p className="bb-stat-label">{s.label}</p>
                  </div>
                </HoverTip>
              ))}
            </div>
          </ScrollReveal>
        </section>

        {/* Problem */}
        <section className="page-shell border-t border-[var(--line)] py-16 sm:py-20">
          <ScrollReveal y={36} blur={6}>
            <h2 className="display max-w-3xl text-[2.5rem] text-balance sm:text-5xl lg:text-6xl">
              Visibility is not{" "}
              <span className="em">conversion</span>.
            </h2>
            <p className="mt-6 max-w-xl text-lg text-[var(--muted)] text-pretty">
              AI shoppers check eligibility, price, and delivery — then leave.
              BuyBound names the lost rupees, proposes bounded fixes, and only
              moves money after policy and mandate say so.
            </p>
          </ScrollReveal>
        </section>

        {/* Capabilities — numbered list, not card grid */}
        <section className="page-shell pb-8 sm:pb-12">
          <ScrollReveal>
            <p className="kicker">Closed loop</p>
            <h2 className="section-title">Four moves.</h2>
          </ScrollReveal>
          <nav className="bb-cap-list mt-6" aria-label="Capabilities">
            {CAPS.map((c) => (
              <Link key={c.n} href={c.href} className="bb-cap-row group">
                <span className="bb-cap-num">{c.n}</span>
                <div>
                  <p className="bb-cap-title">{c.title}</p>
                  <p className="bb-cap-body">{c.body}</p>
                </div>
                <span className="bb-cap-go">
                  Open
                  <ArrowRight
                    className="size-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
              </Link>
            ))}
          </nav>
        </section>

        {/* Policy duel — new layout */}
        <section className="bb-duel-wrap">
          <div className="page-shell py-16 sm:py-20">
            <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-14">
              <ScrollReveal y={32}>
                <p className="kicker">Policy proof</p>
                <h2 className="section-title">
                  Over-cap blocked. In-bounds waits on mandate.
                </h2>
                <p className="section-copy">
                  Over max_discount is blocked. In-bounds clears policy, then
                  consent unlocks Razorpay settlement.
                </p>
              </ScrollReveal>

              <ScrollReveal delay={0.06} y={40}>
                <div className="bb-duel relative">
                  <BorderBeam
                    size={110}
                    duration={7}
                    colorFrom="#F87171"
                    colorTo="#34D399"
                  />
                  <HoverTip content="Proposal over max_discount — deterministic block">
                    <div className="bb-duel-cell cursor-help">
                      <span className="chip chip-bad">Blocked</span>
                      <p className="bb-duel-amount text-[var(--danger)]">₹700</p>
                      <p className="mt-3 text-sm text-[var(--muted)]">
                        Over max_discount
                      </p>
                    </div>
                  </HoverTip>
                  <div className="bb-duel-mid" aria-hidden>
                    vs
                  </div>
                  <HoverTip content="In-bounds after mandate approve">
                    <div className="bb-duel-cell cursor-help">
                      <span className="chip chip-ok">Approved</span>
                      <p className="bb-duel-amount text-[var(--growth)]">₹350</p>
                      <p className="mt-3 text-sm text-[var(--muted)]">
                        After mandate consent
                      </p>
                    </div>
                  </HoverTip>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </section>

        {/* Judge path — horizontal track */}
        <section className="page-shell py-16 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <ScrollReveal y={24}>
              <p className="kicker">Judge path</p>
              <h2 className="section-title">Six scenes. One demo.</h2>
              <p className="section-copy">
                Every Track 01 bar — including graceful failure recovery.
              </p>
            </ScrollReveal>
            <ShimmerCta href="/demo">
              Start the demo
              <ArrowUpRight className="size-4" aria-hidden />
            </ShimmerCta>
          </div>

          <ScrollStagger className="bb-track mt-10" stagger={0.04}>
            {SCENES.map(([title, detail], i) => (
              <ScrollStaggerItem key={title}>
                <HoverTip content={detail}>
                  <article className="bb-track-card cursor-help">
                    <p className="bb-track-num">
                      SCENE {String(i + 1).padStart(2, "0")}
                    </p>
                    <h3 className="mt-3 text-lg font-medium leading-snug">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--muted)]">{detail}</p>
                  </article>
                </HoverTip>
              </ScrollStaggerItem>
            ))}
          </ScrollStagger>
        </section>

        {/* CTA */}
        <section className="bb-footer-cta">
          <Parallax speed={30} className="pointer-events-none absolute inset-0 opacity-50">
            <BackgroundBeams />
          </Parallax>
          <ScrollReveal className="page-shell relative z-10 flex flex-col gap-6 py-16 sm:flex-row sm:items-center sm:justify-between sm:py-20">
            <div className="max-w-xl">
              <h2 className="display text-3xl text-balance sm:text-4xl">
                Run the closed-loop demo.
              </h2>
              <p className="mt-3 text-white/55 text-pretty">
                Same gates with or without Razorpay test keys. Simulator
                results only.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ShimmerCta href="/demo">
                Run complete demo
                <ArrowUpRight className="size-4" aria-hidden />
              </ShimmerCta>
              <Link href="/dashboard" className="btn btn-outline rounded-full">
                Open console
              </Link>
            </div>
          </ScrollReveal>
        </section>
      </main>
      <SiteFooter />
    </SiteShell>
  );
}

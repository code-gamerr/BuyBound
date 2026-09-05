import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[var(--line)] bg-[var(--bg-deep)]">
      <div className="page-shell grid gap-10 py-14 md:grid-cols-[1.5fr_1fr]">
        <div>
          <p className="brand-mark">
            <span className="brand-mark-dot" aria-hidden />
            BuyBound
          </p>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--muted)] text-pretty">
            Track 01 growth agent for Razorpay AI Buildathon — simulate AI
            buyers, gate spend with policy, settle on Razorpay, prove every
            rupee. Agents propose. Policy binds.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm text-[var(--muted)] md:justify-items-end">
          <Link href="/demo" className="hover:text-white">
            Live demo
          </Link>
          <Link href="/how-it-works" className="hover:text-white">
            How it works
          </Link>
          <Link href="/governance" className="hover:text-white">
            Governance
          </Link>
          <Link href="/architecture" className="hover:text-white">
            Architecture
          </Link>
          <Link href="/dashboard" className="hover:text-white">
            Dashboard
          </Link>
        </div>
      </div>
      <div className="border-t border-[var(--line)]">
        <div className="page-shell flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-[var(--muted)]">
          <span>© 2026 BuyBound</span>
          <span>Simulator results only — not live production uplift</span>
        </div>
      </div>
    </footer>
  );
}

export function SiteShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className ?? "flex min-h-dvh flex-col bg-[var(--canvas)]"}>
      {children}
    </div>
  );
}

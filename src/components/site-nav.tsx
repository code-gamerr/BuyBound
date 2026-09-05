"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { HoverTip } from "@/components/ui/hover-fx";

/**
 * Adapted from 21st.dev:
 * - Floating Header (efferd) — centered glass sticky bar + mobile sheet pattern
 * - Navbar 1 (preetsuthar17) — pill shell, motion entrance, full-screen mobile
 * Restyled for BuyBound dark tokens. No shadcn Sheet dependency.
 */

const LINKS = [
  {
    href: "/how-it-works",
    label: "How it works",
    tip: "Closed loop from intent to settlement",
  },
  { href: "/demo", label: "Demo", tip: "Six-scene judge path" },
  { href: "/dashboard", label: "Dashboard", tip: "Merchant console + KPIs" },
  {
    href: "/governance",
    label: "Governance",
    tip: "Policy · mandate · audit rules",
  },
  {
    href: "/architecture",
    label: "Architecture",
    tip: "Agents, policy engine, Razorpay",
  },
] as const;

export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <div className="sticky top-0 z-[var(--z-nav)] pt-4 sm:pt-5">
        <div className="page-shell">
          <motion.header
            initial={reduce ? false : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className={cn(
              "flex w-full items-center justify-between gap-3",
              "rounded-full border border-white/10",
              "bg-[color-mix(in_srgb,var(--canvas-2)_78%,transparent)]",
              "px-2 py-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]",
              "backdrop-blur-xl supports-[backdrop-filter]:bg-[color-mix(in_srgb,var(--canvas-2)_72%,transparent)]"
            )}
          >
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-full py-1 pl-1.5 pr-3 transition-colors hover:bg-white/[0.04]"
            aria-label="BuyBound home"
          >
            <motion.span
              whileHover={reduce ? undefined : { rotate: 4, scale: 1.02 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="flex size-8 items-center justify-center rounded-full bg-[var(--rz-blue)] text-[11px] font-bold text-white shadow-[0_0_0_3px_rgba(42,103,255,0.2)]"
            >
              BB
            </motion.span>
            <span className="hidden text-sm font-semibold tracking-tight sm:inline">
              BuyBound
            </span>
          </Link>

          <nav
            className="hidden items-center gap-0.5 md:flex"
            aria-label="Primary"
          >
            {LINKS.map((link, i) => {
              const active = pathname === link.href;
              return (
                <motion.div
                  key={link.href}
                  initial={reduce ? false : { opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: 0.04 * i, ease: "easeOut" }}
                  whileHover={reduce ? undefined : { y: -0.5 }}
                >
                  <HoverTip content={link.tip} side="bottom">
                    <Link
                      href={link.href}
                      className={cn(
                        "relative rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "text-white"
                          : "text-[var(--muted)] hover:text-white"
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="nav-pill"
                          className="absolute inset-0 rounded-full bg-white/[0.08] ring-1 ring-inset ring-white/10"
                          transition={{
                            type: "spring",
                            stiffness: 380,
                            damping: 32,
                          }}
                        />
                      ) : (
                        <span className="absolute inset-0 -z-10 rounded-full opacity-0 transition-opacity hover:bg-white/[0.05] hover:opacity-100" />
                      )}
                      <span className="relative z-10">{link.label}</span>
                    </Link>
                  </HoverTip>
                </motion.div>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 pr-0.5">
            <motion.div
              initial={reduce ? false : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: 0.15, ease: "easeOut" }}
              className="hidden sm:block"
              whileHover={reduce ? undefined : { scale: 1.02 }}
              whileTap={reduce ? undefined : { scale: 0.99 }}
            >
              <Link
                href="/demo"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--rz-blue)] px-4 text-[13px] font-semibold text-white transition-[box-shadow,background] duration-300 ease-out hover:bg-[#1f56e8] hover:shadow-[0_6px_18px_rgba(42,103,255,0.28)]"
              >
                Run demo
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            </motion.div>

            <motion.button
              type="button"
              whileTap={reduce ? undefined : { scale: 0.92 }}
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white md:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="size-4" /> : <Menu className="size-4" />}
            </motion.button>
          </div>
        </motion.header>
        </div>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-[var(--z-overlay)] md:hidden"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <button
              type="button"
              className="absolute inset-0 bg-[var(--bg-deep)]/90 backdrop-blur-md"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            />
            <motion.nav
              aria-label="Mobile"
              className="absolute inset-x-0 top-0 flex min-h-dvh flex-col px-6 pb-10 pt-24"
              initial={reduce ? false : { opacity: 0, x: "18%" }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: "12%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
            >
              <button
                type="button"
                className="absolute top-6 right-6 inline-flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
              >
                <X className="size-4" />
              </button>

              <div className="mb-8 flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-[var(--rz-blue)] text-xs font-bold text-white">
                  BB
                </span>
                <div>
                  <p className="font-semibold">BuyBound</p>
                  <p className="text-xs text-[var(--muted)]">Track 01 · Razorpay</p>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                {LINKS.map((link, i) => (
                  <motion.div
                    key={link.href}
                    initial={reduce ? false : { opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 * i + 0.05 }}
                  >
                    <Link
                      href={link.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center justify-between rounded-2xl px-4 py-3.5 text-lg",
                        pathname === link.href
                          ? "bg-white/[0.07] font-semibold text-white"
                          : "text-[var(--muted)]"
                      )}
                    >
                      {link.label}
                      <span className="text-xs tabular-nums text-white/25">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </Link>
                  </motion.div>
                ))}
              </div>

              <motion.div
                className="mt-auto pt-8"
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
              >
                <Link
                  href="/demo"
                  onClick={() => setOpen(false)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rz-blue)] px-5 py-3.5 text-base font-semibold text-white"
                >
                  Run live demo
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </motion.div>
            </motion.nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

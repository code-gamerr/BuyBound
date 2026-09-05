"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

/** Magic UI — Shimmer CTA */
export function ShimmerCta({
  children,
  className,
  href,
}: {
  children: React.ReactNode;
  className?: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-full bg-[var(--rz-blue)] px-6 text-sm font-semibold text-white",
        "shadow-[0_0_0_1px_rgba(42,103,255,0.4),0_8px_28px_rgba(42,103,255,0.35)]",
        "transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-px hover:shadow-[0_0_0_1px_rgba(42,103,255,0.35),0_10px_28px_rgba(42,103,255,0.28)]",
        "active:translate-y-0 active:scale-[0.99]",
        className
      )}
    >
      <span
        className="pointer-events-none absolute inset-0 animate-shimmer-slide bg-gradient-to-r from-transparent via-white/25 to-transparent"
        aria-hidden
      />
      <span className="relative z-10 inline-flex items-center gap-2">
        {children}
      </span>
    </Link>
  );
}

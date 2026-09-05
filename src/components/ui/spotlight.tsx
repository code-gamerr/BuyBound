"use client";

import { useMotionValue, useMotionTemplate, motion } from "motion/react";
import { useCallback, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

/** Aceternity — Spotlight (mouse-follow glow) */
export function Spotlight({
  children,
  className,
  size = 420,
}: {
  children: React.ReactNode;
  className?: string;
  size?: number;
}) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const background = useMotionTemplate`radial-gradient(${size}px circle at ${mouseX}px ${mouseY}px, rgba(42,103,255,0.18), transparent 55%)`;

  const onMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const { left, top } = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - left);
      mouseY.set(e.clientY - top);
    },
    [mouseX, mouseY]
  );

  return (
    <div
      onMouseMove={onMove}
      className={cn("group relative overflow-hidden", className)}
    >
      <motion.div
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background }}
      />
      {children}
    </div>
  );
}

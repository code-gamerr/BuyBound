"use client";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const soft = { duration: 0.28, ease: [0.25, 0.1, 0.25, 1] as const };

/** Soft hover / focus tip */
export function HoverTip({
  children,
  content,
  side = "top",
  className,
}: {
  children: ReactNode;
  content: ReactNode;
  side?: "top" | "bottom";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const tipId = useId();

  return (
    <span
      className={cn(
        "relative inline-flex max-w-full",
        (className?.includes("block") || className?.includes("w-full")) &&
          "!block w-full min-w-0",
        className
      )}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span
        className={cn(
          "inline-flex max-w-full",
          (className?.includes("w-full") || className?.includes("block")) &&
            "block w-full"
        )}
        aria-describedby={open ? tipId : undefined}
      >
        {children}
      </span>
      <AnimatePresence>
        {open ? (
          <motion.span
            id={tipId}
            role="tooltip"
            initial={
              reduce ? false : { opacity: 0, y: side === "top" ? 4 : -4 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={
              reduce
                ? undefined
                : { opacity: 0, y: side === "top" ? 3 : -3 }
            }
            transition={soft}
            className={cn(
              "pointer-events-none absolute left-1/2 z-[var(--z-overlay)] w-max max-w-[16rem] -translate-x-1/2",
              "rounded-lg border border-white/[0.08] bg-[var(--canvas-2)]/95 px-3 py-2 text-left text-xs leading-relaxed shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm",
              side === "top"
                ? "bottom-[calc(100%+0.45rem)]"
                : "top-[calc(100%+0.45rem)]"
            )}
          >
            <span className="text-[var(--ink)]/90">{content}</span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}

/** Soft card lift on hover */
export function HoverPop({
  children,
  className,
  tip,
}: {
  children: ReactNode;
  className?: string;
  tip?: ReactNode;
}) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);

  return (
    <motion.div
      className={cn("relative h-full", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      whileHover={
        reduce
          ? undefined
          : {
              y: -2,
              transition: soft,
            }
      }
    >
      {children}
      <AnimatePresence>
        {tip && open ? (
          <motion.div
            role="tooltip"
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 3 }}
            transition={soft}
            className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded-xl border border-white/[0.08] bg-[var(--bg-deep)]/90 px-3 py-2 text-xs leading-relaxed text-[var(--muted)] shadow-[0_10px_28px_rgba(0,0,0,0.4)] backdrop-blur-md"
          >
            <span className="font-medium text-[var(--ink)]/90">{tip}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

/** Soft chip hover */
export function HoverChip({
  children,
  tip,
  className,
}: {
  children: ReactNode;
  tip?: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const inner = (
    <motion.span
      className={cn(
        "inline-flex cursor-default items-center rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 text-sm font-medium text-[var(--muted)]",
        "transition-[color,background-color,border-color] duration-300 ease-out",
        "hover:border-white/18 hover:bg-white/[0.06] hover:text-[var(--ink)]",
        className
      )}
      whileHover={reduce ? undefined : { y: -1 }}
      transition={soft}
    >
      {children}
    </motion.span>
  );

  if (!tip) return inner;
  return (
    <HoverTip content={tip} side="top">
      {inner}
    </HoverTip>
  );
}

"use client";

import { useRef } from "react";
import { motion, useInView, type UseInViewOptions } from "motion/react";
import { cn } from "@/lib/utils";

/** Magic UI — Blur Fade */
export function BlurFade({
  children,
  className,
  duration = 0.4,
  delay = 0,
  offset = 8,
  direction = "up",
  inViewMargin = "-50px",
  blur = "6px",
}: {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  offset?: number;
  direction?: "up" | "down" | "left" | "right";
  inViewMargin?: UseInViewOptions["margin"];
  blur?: string;
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: inViewMargin });
  const axis = direction === "left" || direction === "right" ? "x" : "y";
  const from =
    direction === "right" || direction === "down" ? -offset : offset;

  return (
    <motion.div
      ref={ref}
      className={cn(className)}
      initial={{
        opacity: 0,
        filter: `blur(${blur})`,
        [axis]: from,
      }}
      animate={
        inView
          ? { opacity: 1, filter: "blur(0px)", [axis]: 0 }
          : undefined
      }
      transition={{ delay: 0.04 + delay, duration, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

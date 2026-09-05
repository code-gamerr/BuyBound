"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** Aceternity / React Bits — word-by-word text reveal */
export function TextGenerate({
  words,
  className,
}: {
  words: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const parts = words.split(" ");

  return (
    <span className={cn("inline", className)}>
      {parts.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          className="mr-[0.28em] inline-block"
          initial={reduce ? false : { opacity: 0, filter: "blur(6px)", y: 6 }}
          animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
          transition={{
            duration: 0.35,
            delay: reduce ? 0 : 0.04 * i,
            ease: "easeOut",
          }}
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

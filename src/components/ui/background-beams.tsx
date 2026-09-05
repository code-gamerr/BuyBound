"use client";

import { cn } from "@/lib/utils";

/** Aceternity-inspired — SVG path beams for hero */
export function BackgroundBeams({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
      aria-hidden
    >
      <svg
        className="absolute h-full w-full"
        width="100%"
        height="100%"
        viewBox="0 0 1200 800"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="beamA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2A67FF" stopOpacity="0" />
            <stop offset="50%" stopColor="#2A67FF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#93B4FF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="beamB" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0" />
            <stop offset="50%" stopColor="#2A67FF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-100 120 C 200 80, 400 220, 700 160 S 1100 40, 1400 120"
          stroke="url(#beamA)"
          strokeWidth="1.2"
          className="animate-beam-draw"
        />
        <path
          d="M-80 340 C 240 280, 480 420, 760 360 S 1120 260, 1380 340"
          stroke="url(#beamB)"
          strokeWidth="1"
          className="animate-beam-draw [animation-delay:1.2s]"
        />
        <path
          d="M-60 560 C 260 500, 520 640, 820 560 S 1160 480, 1400 560"
          stroke="url(#beamA)"
          strokeWidth="1.1"
          className="animate-beam-draw [animation-delay:2.1s]"
        />
      </svg>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(42,103,255,0.12),transparent_55%)]" />
    </div>
  );
}

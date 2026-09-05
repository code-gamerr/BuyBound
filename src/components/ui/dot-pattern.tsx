import { cn } from "@/lib/utils";

/** Magic UI — Dot Pattern */
export function DotPattern({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0",
        "[background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)]",
        "[background-size:18px_18px]",
        "[mask-image:radial-gradient(ellipse_at_center,black,transparent_72%)]",
        className
      )}
    />
  );
}

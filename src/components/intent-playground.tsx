"use client";

import { useState } from "react";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRESETS = [
  {
    label: "Black runners tomorrow",
    body: {
      query:
        "Find black running shoes under ₹4,000, size 9, deliverable tomorrow.",
      category: "running_shoes",
      color: "black",
      size: "9",
      max_price: 4000,
      max_delivery_days: 1,
    },
  },
  {
    label: "Dev laptop",
    body: {
      query: "I need a laptop under ₹70,000 for programming.",
      category: "laptop",
      max_price: 70000,
      use_case: "programming",
    },
  },
  {
    label: "Father gift",
    body: {
      query: "Find a birthday gift for my father under ₹5,000.",
      category: "gift",
      max_price: 5000,
      gift: true,
    },
  },
];

type EvalResponse = {
  result: {
    would_purchase: boolean;
    conversion_probability: number;
    loss_reason: string;
    checks: Record<string, boolean>;
    notes: string[];
    revenue_if_won: number;
  };
  product?: {
    id: string;
    name: string;
    price: number;
    delivery_days: number | null;
  } | null;
};

export function IntentPlayground() {
  const [query, setQuery] = useState(PRESETS[0].body.query);
  const [payload, setPayload] = useState(PRESETS[0].body);
  const [result, setResult] = useState<EvalResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function evaluate(next = { ...payload, query }) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/intent/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Evaluate failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Evaluate failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="surface rounded-2xl p-5">
      <h3 className="display text-xl">AI Buyer Intent Playground</h3>
      <p className="mt-1 text-sm text-[var(--muted)] text-pretty">
        Evaluate the merchant exactly like an AI buyer would.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className={cn(
              "chip",
              query === p.body.query && "chip-active"
            )}
            onClick={() => {
              setPayload(p.body);
              setQuery(p.body.query);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <textarea
        className="field mt-3"
        rows={3}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Buyer intent query"
      />

      <button
        type="button"
        className="btn btn-primary mt-3"
        disabled={busy}
        aria-busy={busy}
        onClick={() => evaluate({ ...payload, query })}
      >
        {busy ? "Evaluating…" : "Evaluate intent"}
      </button>

      {error && (
        <p className="mt-2 text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-4 space-y-3 rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <span
              className={cn(
                "chip !cursor-default",
                result.result.would_purchase ? "chip-ok" : "chip-bad"
              )}
            >
              {result.result.would_purchase
                ? "WOULD PURCHASE"
                : "LOST OPPORTUNITY"}
            </span>
            <span className="chip !cursor-default tabular-nums">
              p(convert){" "}
              {(result.result.conversion_probability * 100).toFixed(1)}%
            </span>
            {!result.result.would_purchase && (
              <span className="chip !cursor-default">
                {result.result.loss_reason}
              </span>
            )}
          </div>
          {result.product && (
            <p className="text-pretty">
              Recommended: <strong>{result.product.name}</strong> (
              {formatInr(result.product.price)}) · delivery{" "}
              {result.product.delivery_days === null
                ? "missing"
                : `${result.product.delivery_days}d`}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {Object.entries(result.result.checks).map(([k, ok]) => (
              <span
                key={k}
                className={cn(
                  "chip !cursor-default",
                  ok ? "chip-ok" : "chip-bad"
                )}
              >
                {ok ? "pass" : "fail"} {k}
              </span>
            ))}
          </div>
          <ul className="list-disc space-y-1 pl-5 text-[var(--muted)]">
            {result.result.notes.map((n) => (
              <li key={n} className="text-pretty">
                {n}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

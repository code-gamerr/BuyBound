import { NextResponse } from "next/server";
import { evaluateIntentWithMl } from "@/lib/simulator";
import { loadState } from "@/lib/store";
import { randomUUID } from "crypto";
import type { BuyerIntent } from "@/lib/types";
import { mlHealth } from "@/lib/ml/client";
import { intentInputSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = intentInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid buyer intent", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const input = parsed.data;
  const state = await loadState();
  const health = await mlHealth();

  const intent: BuyerIntent = {
    id: randomUUID(),
    ...input,
  };

  const result = await evaluateIntentWithMl(state, intent);
  const product = state.products.find((p) => p.id === result.recommended_product_id);

  return NextResponse.json({ intent, result, product, ml: health });
}

import { NextResponse } from "next/server";
import { computeCommerceScore } from "@/lib/commerce-score";
import { loadState } from "@/lib/store";
import { buildDiscovery } from "@/lib/ucp/mappers";

export async function GET(req: Request) {
  const state = await loadState();
  const url = new URL(req.url);
  const baseUrl = `${url.protocol}//${url.host}`;
  return NextResponse.json({
    ...buildDiscovery(state, baseUrl),
    ai_commerce_score: computeCommerceScore(state),
  });
}

import { NextResponse } from "next/server";
import { computeKpis } from "@/lib/metrics";
import { loadState } from "@/lib/store";

export async function GET() {
  const state = await loadState();
  return NextResponse.json(computeKpis(state));
}

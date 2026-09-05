import { NextResponse } from "next/server";
import { verifyAuditChain } from "@/lib/audit";
import { loadState } from "@/lib/store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(200, Number(searchParams.get("limit") ?? 50));
  const verify = searchParams.get("verify") === "true";
  const state = await loadState();
  const chain = verifyAuditChain(state.audit);

  return NextResponse.json({
    audit: state.audit.slice(0, limit),
    count: state.audit.length,
    ...(verify ? { chain_verification: chain } : {}),
  });
}

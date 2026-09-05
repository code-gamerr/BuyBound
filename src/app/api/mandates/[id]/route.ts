import { NextResponse } from "next/server";
import { approveMandate, rejectMandate } from "@/lib/mandates";
import { updateState, loadState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const state = await loadState();
  const mandate = state.mandates.find((m) => m.mandate_id === id);
  if (!mandate) {
    return NextResponse.json({ error: "Mandate not found" }, { status: 404 });
  }
  return NextResponse.json({ mandate });
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const action = url.pathname.endsWith("/approve")
    ? "approve"
    : url.pathname.endsWith("/reject")
      ? "reject"
      : null;

  if (!action) {
    return NextResponse.json({ error: "Use /approve or /reject" }, { status: 400 });
  }

  try {
    await updateState(async (state) => {
      if (action === "approve") approveMandate(state, id);
      else rejectMandate(state, id);
      return state;
    });
    const state = await loadState();
    const mandate = state.mandates.find((m) => m.mandate_id === id);
    return NextResponse.json({ mandate });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Consent action failed" },
      { status: 400 }
    );
  }
}

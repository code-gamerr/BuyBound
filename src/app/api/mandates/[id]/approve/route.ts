import { NextResponse } from "next/server";
import { approveMandate } from "@/lib/mandates";
import { updateState, loadState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = requireApiKey(_req);
  if (auth) return auth;
  const { id } = await ctx.params;
  try {
    await updateState((state) => {
      approveMandate(state, id);
      return state;
    });
    const state = await loadState();
    const mandate = state.mandates.find((m) => m.mandate_id === id);
    return NextResponse.json({ mandate, status: "approved" });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Approval failed" },
      { status: 400 }
    );
  }
}

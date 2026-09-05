import { NextResponse } from "next/server";
import { createMandate } from "@/lib/mandates";
import { updateState } from "@/lib/store";
import type { MandateScope, ProposedAction } from "@/lib/types";
import {
  authenticatedAgentId,
  requireAgentIdentity,
  requireApiKey,
} from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const identity = requireAgentIdentity(req);
  if (identity) return identity;
  try {
    const body = await req.json();
    const agent_id = authenticatedAgentId(req);
    const scope = (body.scope as MandateScope) ?? "discount";
    const proposed_action = body.proposed_action as ProposedAction;

    if (!proposed_action?.type) {
      return NextResponse.json({ error: "proposed_action required" }, { status: 400 });
    }

    let createdId: string | undefined;

    await updateState((state) => {
      const m = createMandate(state, {
        agent_id,
        scope,
        proposed_action,
        session_id: body.session_id,
        intent_id: body.intent_id,
      });
      createdId = m.mandate_id;
      return state;
    });

    const { loadState } = await import("@/lib/store");
    const state = await loadState();
    const mandate = state.mandates.find((m) => m.mandate_id === createdId);

    return NextResponse.json({ mandate }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Mandate creation failed" },
      { status: 400 }
    );
  }
}

export async function GET() {
  const { loadState } = await import("@/lib/store");
  const state = await loadState();
  return NextResponse.json({
    mandates: state.mandates.slice(0, 50),
    count: state.mandates.length,
  });
}

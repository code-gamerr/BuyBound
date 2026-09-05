import { NextResponse } from "next/server";
import { evaluatePolicy } from "@/lib/policy-engine";
import { loadState, updateState } from "@/lib/store";
import type { AllowedAction } from "@/lib/types";
import { requireApiKey } from "@/lib/auth";
import { policyInputSchema } from "@/lib/schemas";
import { appendAudit } from "@/lib/audit";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const rawBody = await req.json().catch(() => null);
  const parsed = policyInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid policy input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const body = parsed.data;
  const action = body.action as AllowedAction;
  if (
    (action === "offer_discount" || action === "add_bundle") &&
    (body.discount === undefined || body.discount <= 0)
  ) {
    return NextResponse.json(
      { error: "A positive discount is required for this action" },
      { status: 400 }
    );
  }
  if (action === "create_order" && (body.order_value === undefined || body.order_value <= 0)) {
    return NextResponse.json(
      { error: "A positive order_value is required for create_order" },
      { status: 400 }
    );
  }
  let decision:
    | ReturnType<typeof evaluatePolicy>
    | undefined;
  const responseState = await updateState((state) => {
    decision = evaluatePolicy(state.policy, action, {
      discount: body.discount,
      order_value: body.order_value,
      campaign_spend: state.campaign_spend,
      additional_spend: body.discount !== undefined ? Number(body.discount) : undefined,
      user_confirmed: body.user_confirmed,
    });
    appendAudit(state, {
      agent_id: "policy_api",
      agent_version: "1.0.0",
      event_type: "policy.evaluated",
      reason: decision.reason,
      policy_checked: true,
      policy_result: decision.result,
      discount: body.discount,
      final_result: decision.result.toLowerCase(),
      meta: { action, order_value: body.order_value },
    });
    return state;
  });

  return NextResponse.json({
    action,
    input: {
      discount: body.discount,
      order_value: body.order_value,
      user_confirmed: body.user_confirmed,
    },
    policy: responseState.policy,
    decision,
  });
}

export async function GET() {
  const state = await loadState();
  return NextResponse.json({ policy: state.policy, campaign_spend: state.campaign_spend });
}

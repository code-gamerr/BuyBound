import { NextResponse } from "next/server";
import { reconcilePaymentStatus } from "@/lib/checkout";
import { requireApiKey } from "@/lib/auth";
import { updateState } from "@/lib/store";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  try {
    const body = await req.json();
    const order_id = body.order_id as string | undefined;
    if (!order_id) {
      return NextResponse.json({ error: "order_id required" }, { status: 400 });
    }
    let result:
      | Awaited<ReturnType<typeof reconcilePaymentStatus>>
      | undefined;
    await updateState(async (state) => {
      result = await reconcilePaymentStatus(state, order_id);
      return state;
    });
    return NextResponse.json(result, { status: result?.ok ? 200 : 409 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Reconciliation failed" },
      { status: 400 }
    );
  }
}

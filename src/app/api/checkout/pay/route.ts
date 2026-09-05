import { NextResponse } from "next/server";
import { attemptPayment } from "@/lib/checkout";
import { updateState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  try {
    const body = await req.json();
    const order_id = body.order_id as string;
    const force_fail = body.force_fail as boolean | undefined;
    const payment_id = body.payment_id as string | undefined;
    const signature = body.signature as string | undefined;
    const payment_attempt_id = body.payment_attempt_id as string | undefined;
    if (!order_id) {
      return NextResponse.json({ error: "order_id required" }, { status: 400 });
    }

    let result: Awaited<ReturnType<typeof attemptPayment>> | undefined;
    await updateState((state) => {
      return attemptPayment(state, order_id, {
        force_fail,
        payment_id,
        signature,
        payment_attempt_id,
      }).then((next) => {
        result = next;
        return state;
      });
    });

    return NextResponse.json(result, { status: result?.ok ? 200 : 400 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Payment failed" },
      { status: 400 }
    );
  }
}

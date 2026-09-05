import { NextResponse } from "next/server";
import { retryPayment } from "@/lib/checkout";
import { updateState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  try {
    const body = await req.json();
    const order_id = body.order_id as string;
    const user_confirmed = body.user_confirmed === true;
    const mandate_id = body.mandate_id as string | undefined;
    const payment_id = body.payment_id as string | undefined;
    const signature = body.signature as string | undefined;
    if (!order_id) {
      return NextResponse.json({ error: "order_id required" }, { status: 400 });
    }

    let result: Awaited<ReturnType<typeof retryPayment>> | undefined;
    await updateState((state) => {
      return retryPayment(state, order_id, {
        user_confirmed,
        mandate_id,
        payment_id,
        signature,
      }).then((next) => {
        result = next;
        return state;
      });
    });

    return NextResponse.json(result, { status: result?.ok ? 200 : 409 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Retry failed" },
      { status: 400 }
    );
  }
}

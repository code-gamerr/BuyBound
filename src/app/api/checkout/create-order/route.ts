import { NextResponse } from "next/server";
import { createCheckoutOrder } from "@/lib/checkout";
import { getKeyId } from "@/lib/razorpay";
import { updateState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

type CheckoutResult = Awaited<ReturnType<typeof createCheckoutOrder>>;

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  try {
    const body = await req.json();
    const product_id = body.product_id as string;
    const buyer_intent =
      (body.buyer_intent as string) ||
      "Find black running shoes under ₹4,000, size 9, deliverable tomorrow.";
    const user_confirmed = body.user_confirmed === true;
    const include_upsell = Boolean(body.include_upsell);
    const force_fail = Boolean(body.force_fail);

    if (!product_id) {
      return NextResponse.json({ error: "product_id required" }, { status: 400 });
    }

    const holder: { value?: CheckoutResult } = {};

    await updateState(async (state) => {
      holder.value = await createCheckoutOrder(state, {
        product_id,
        buyer_intent,
        user_confirmed,
        include_upsell,
        force_fail,
        mandate_id: body.mandate_id as string | undefined,
        order_id: body.order_id as string | undefined,
        idempotency_key: body.idempotency_key as string | undefined,
      });
      return state;
    });

    if (!holder.value) {
      return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
    }
    if ("pending_mandate" in holder.value) {
      return NextResponse.json(
        {
          error: "User confirmation required",
          mandate: holder.value.pending_mandate,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      order: holder.value.order,
      razorpay: holder.value.razorpay,
      upsell_id: holder.value.upsell_id,
      key_id: getKeyId(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Order create failed" },
      { status: 400 }
    );
  }
}

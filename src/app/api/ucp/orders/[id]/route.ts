import { NextResponse } from "next/server";
import { loadState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const { id } = await ctx.params;
  const state = await loadState();
  const order = state.orders.find((o) => o.id === id || o.razorpay_order_id === id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({
    order: {
      id: order.id,
      status: order.status,
      product_id: order.product_id,
      amount: order.amount,
      discount: order.discount,
      currency: order.currency,
      payment_id: order.payment_id,
      retries: order.retries,
      created_at: order.created_at,
      razorpay_order_id: order.razorpay_order_id,
    },
  });
}

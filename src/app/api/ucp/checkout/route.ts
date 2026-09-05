import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createCheckoutOrder } from "@/lib/checkout";
import { getProduct } from "@/lib/knowledge-graph";
import { getKeyId } from "@/lib/razorpay";
import { loadState, updateState } from "@/lib/store";
import { getCart } from "@/lib/ucp/cart-store";
import { authenticatedAgentId, requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  try {
    const body = await req.json();
    const cartId = body.cart_id as string | undefined;
    const product_id = body.product_id as string | undefined;
    const buyer_intent =
      (body.buyer_intent as string) ||
      "UCP checkout session — AI buyer intent";
    const user_confirmed = body.user_confirmed === true;
    const buyerId = authenticatedAgentId(req);

    let targetProductId = product_id;
    let cartItems:
      | Array<{ product_id: string; quantity: number; unit_price: number }>
      | undefined;
    if (cartId) {
      const state = await loadState();
      const cart = getCart(state, cartId, buyerId);
      if (!cart) {
        return NextResponse.json({ error: "Cart not found" }, { status: 404 });
      }
      if (cart.lines.length === 0) {
        return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
      }
      cartItems = cart.lines;
      targetProductId = cart.lines[0].product_id;
    }

    if (!targetProductId) {
      return NextResponse.json(
        { error: "product_id or cart_id with items required" },
        { status: 400 }
      );
    }

    const state = await loadState();
    const product = getProduct(state, targetProductId);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (
      cartItems?.some((item) => {
        const cartProduct = getProduct(state, item.product_id);
        return (
          !cartProduct ||
          item.unit_price !== cartProduct.price ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0 ||
          item.quantity > cartProduct.inventory
        );
      })
    ) {
      return NextResponse.json(
        { error: "Cart contains an invalid or unavailable item" },
        { status: 400 }
      );
    }

    const holder: {
      value?: Awaited<ReturnType<typeof createCheckoutOrder>>;
    } = {};

    await updateState(async (s) => {
      holder.value = await createCheckoutOrder(s, {
        product_id: targetProductId!,
        buyer_intent,
        user_confirmed,
        include_upsell: Boolean(body.include_upsell),
        force_fail: Boolean(body.force_fail),
        cart_id: cartId,
        cart_items: cartItems,
        mandate_id: body.mandate_id as string | undefined,
        order_id: body.order_id as string | undefined,
        idempotency_key: body.idempotency_key as string | undefined,
      });
      return s;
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

    const checkoutId = randomUUID();
    const session = {
      cart_id: cartId ?? null,
      checkout_id: checkoutId,
      status: "pending_payment" as const,
      order_id: holder.value.order.id,
      amount: holder.value.order.amount,
      currency: "INR" as const,
      policy_result: "APPROVED",
      razorpay_order_id: holder.value.razorpay.id,
    };

    return NextResponse.json({
      session,
      order: holder.value.order,
      razorpay: holder.value.razorpay,
      key_id: getKeyId(),
    });
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : "Checkout failed",
        session: {
          status: "blocked",
          policy_result: "BLOCKED",
        },
      },
      { status: 400 }
    );
  }
}

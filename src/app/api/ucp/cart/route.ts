import { NextResponse } from "next/server";
import { getProduct } from "@/lib/knowledge-graph";
import { loadState, updateState } from "@/lib/store";
import { addCartLine, createCart, getCart } from "@/lib/ucp/cart-store";
import { authenticatedAgentId, requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "A JSON object is required" }, { status: 400 });
  }
  const buyerId = authenticatedAgentId(req);

  if (body.cart_id && body.product_id) {
    let result:
      | Awaited<ReturnType<typeof addCartLine>>
      | undefined;
    try {
      await updateState((state) => {
        const product = getProduct(state, String(body.product_id));
        if (!product) throw new Error("Product not found");
        const cart = getCart(state, String(body.cart_id), buyerId);
        if (!cart) throw new Error("Cart not found");
        const quantity = body.quantity === undefined ? 1 : Number(body.quantity);
        const existingQuantity =
          cart.lines.find((line) => line.product_id === product.id)?.quantity ?? 0;
        if (
          !Number.isInteger(quantity) ||
          quantity <= 0 ||
          existingQuantity + quantity > product.inventory
        ) {
          throw new Error("Quantity must be a positive integer within inventory");
        }
        result = addCartLine(state, cart.id, buyerId, {
          product_id: product.id,
          unit_price: product.price,
          quantity,
        });
        return state;
      });
      return NextResponse.json({ cart: result });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Cart update failed";
      return NextResponse.json(
        { error: message },
        { status: message === "Product not found" || message === "Cart not found" ? 404 : 400 }
      );
    }
  }

  if (body.cart_id || body.product_id) {
    return NextResponse.json(
      { error: "cart_id and product_id are required together" },
      { status: 400 }
    );
  }

  const holder: { cart?: Awaited<ReturnType<typeof createCart>> } = {};
  await updateState((state) => {
    holder.cart = createCart(state, buyerId);
    return state;
  });
  const cart = holder.cart;
  if (!cart) {
    return NextResponse.json({ error: "Cart creation failed" }, { status: 500 });
  }
  return NextResponse.json({ cart }, { status: 201 });
}

export async function GET(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const url = new URL(req.url);
  const cartId = url.searchParams.get("id");
  if (!cartId) {
    return NextResponse.json({ error: "id query param required" }, { status: 400 });
  }
  const state = await loadState();
  const cart = getCart(state, cartId, authenticatedAgentId(req));
  if (!cart) {
    return NextResponse.json({ error: "Cart not found" }, { status: 404 });
  }
  return NextResponse.json({ cart });
}

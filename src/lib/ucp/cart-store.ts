import { randomUUID } from "crypto";
import type { MerchantState } from "../types";
import type { UcpCart, UcpCartLine } from "./types";

export function createCart(state: MerchantState, buyerId: string): UcpCart {
  const now = new Date().toISOString();
  const cart: UcpCart = {
    id: randomUUID(),
    merchant_id: state.merchant_id,
    buyer_id: buyerId,
    lines: [],
    subtotal: 0,
    currency: "INR",
    created_at: now,
    updated_at: now,
  };
  state.ucp_carts ??= [];
  state.ucp_carts.unshift(cart);
  return cart;
}

export function getCart(
  state: MerchantState,
  cartId: string,
  buyerId: string
): UcpCart | undefined {
  return state.ucp_carts?.find(
    (cart) =>
      cart.id === cartId &&
      cart.merchant_id === state.merchant_id &&
      cart.buyer_id === buyerId
  );
}

function recalc(cart: UcpCart) {
  cart.subtotal = cart.lines.reduce(
    (s, l) => s + l.unit_price * l.quantity,
    0
  );
  cart.updated_at = new Date().toISOString();
}

export function addCartLine(
  state: MerchantState,
  cartId: string,
  buyerId: string,
  line: Omit<UcpCartLine, "quantity"> & { quantity?: number }
): UcpCart {
  const cart = getCart(state, cartId, buyerId);
  if (!cart) throw new Error("Cart not found");

  const qty = line.quantity ?? 1;
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error("Quantity must be a positive integer");
  }
  const existing = cart.lines.find((l) => l.product_id === line.product_id);
  if (existing) {
    existing.quantity += qty;
  } else {
    cart.lines.push({
      product_id: line.product_id,
      quantity: qty,
      unit_price: line.unit_price,
    });
  }
  recalc(cart);
  return cart;
}

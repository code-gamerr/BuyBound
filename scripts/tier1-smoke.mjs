#!/usr/bin/env node
import crypto from "crypto";

const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const apiKey = process.env.AGENT_API_KEY || "demo-agent-key";
const auth = { "x-api-key": apiKey };
const jsonHeaders = { ...auth, "Content-Type": "application/json" };

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  return { status: response.status, body: await response.json() };
}

async function main() {
  const unauthenticated = await request("/api/checkout/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product_id: "sku-demo-run-01" }),
  });
  if (unauthenticated.status !== 401) {
    throw new Error("Protected checkout accepted an unauthenticated request");
  }

  await request("/api/merchant", { method: "DELETE", headers: auth });
  const invalidCatalog = await request("/agent/catalog.json?limit=0");
  if (invalidCatalog.status !== 400) throw new Error("Invalid catalog limit was accepted");
  const oversizedCatalog = await request("/agent/catalog.json?limit=999999");
  if (oversizedCatalog.status !== 400) throw new Error("Catalog pagination cap was not enforced");
  const maxCatalog = await request("/agent/catalog.json?limit=500");
  if (maxCatalog.status !== 200 || maxCatalog.body.returned_count > 500) {
    throw new Error("Catalog limit 500 was not accepted");
  }
  const shoeCatalog = await request("/agent/catalog.json?category=running_shoes");
  if (
    shoeCatalog.status !== 200 ||
    shoeCatalog.body.products.some((item) => item.category !== "running_shoes")
  ) {
    throw new Error("Catalog category filter returned unrelated products");
  }
  const futureCatalog = await request(
    "/agent/catalog.json?updated_since=2999-01-01T00:00:00.000Z"
  );
  if (futureCatalog.body.products.length !== 0) {
    throw new Error("Future catalog cursor did not return an empty page");
  }
  const invalidPolicy = await request("/api/policy", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ action: "offer_discount" }),
  });
  if (invalidPolicy.status !== 400) throw new Error("Missing discount was accepted");
  const forgedIdentity = await request("/api/mandates", {
    method: "POST",
    headers: { ...jsonHeaders, "x-agent-id": "growth-agent" },
    body: JSON.stringify({
      scope: "discount",
      proposed_action: { type: "discount", amount: 100, currency: "INR" },
    }),
  });
  if (forgedIdentity.status !== 403) throw new Error("Forged agent identity was accepted");
  const invalidIntent = await request("/api/intent/evaluate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: "x", max_price: -1 }),
  });
  if (invalidIntent.status !== 400) throw new Error("Invalid intent budget was accepted");

  const merchant = await request("/api/merchant");
  const cart = await request("/api/ucp/cart", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({}),
  });
  if (cart.status !== 201) throw new Error("UCP cart was not created");
  const cartProduct = merchant.body.products.find(
    (item) => item.inventory >= 2 && item.category === "running_shoes"
  );
  const cartLine = await request("/api/ucp/cart", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      cart_id: cart.body.cart.id,
      product_id: cartProduct.id,
      quantity: 2,
    }),
  });
  if (cartLine.status !== 200 || cartLine.body.cart.subtotal !== cartProduct.price * 2) {
    throw new Error("UCP cart line or subtotal is incorrect");
  }
  const cartSecondProduct = merchant.body.products.find(
    (item) => item.id !== cartProduct.id && item.inventory > 0
  );
  const cartSecondLine = await request("/api/ucp/cart", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      cart_id: cart.body.cart.id,
      product_id: cartSecondProduct.id,
      quantity: 1,
    }),
  });
  if (cartSecondLine.status !== 200) throw new Error("UCP multi-line cart update failed");
  const ucpCheckout = await request("/api/ucp/checkout", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ cart_id: cart.body.cart.id }),
  });
  if (ucpCheckout.status !== 409) throw new Error("UCP checkout did not require consent");
  const expectedCartTotal = cartSecondLine.body.cart.subtotal;
  if (ucpCheckout.body.mandate?.proposed_action?.order_total !== expectedCartTotal) {
    throw new Error("UCP checkout ignored cart lines or quantities");
  }
  const invalidCartLine = await request("/api/ucp/cart", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      cart_id: cart.body.cart.id,
      product_id: cartProduct.id,
      quantity: -1,
    }),
  });
  if (invalidCartLine.status !== 400) throw new Error("Invalid UCP quantity was accepted");
  const unauthenticatedMl = await request("/api/ml/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: "running shoes" }),
  });
  if (unauthenticatedMl.status !== 401) throw new Error("ML control route is unauthenticated");
  const lifecycleMandate = await request("/api/mandates", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      scope: "discount",
      proposed_action: { type: "discount", amount: 100, currency: "INR" },
    }),
  });
  const lifecycleId = lifecycleMandate.body.mandate.mandate_id;
  const lifecycleApproval = await request(`/api/mandates/${lifecycleId}/approve`, {
    method: "POST",
    headers: auth,
  });
  if (lifecycleApproval.status !== 200) throw new Error("Lifecycle mandate approval failed");
  const lifecycleReject = await request(`/api/mandates/${lifecycleId}/reject`, {
    method: "POST",
    headers: auth,
  });
  if (lifecycleReject.status !== 400) throw new Error("Approved mandate became rejected");
  const product = merchant.body.products.find(
    (item) => item.category === "running_shoes" && item.inventory > 0
  );
  const pending = await request("/api/checkout/create-order", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ product_id: product.id }),
  });
  if (pending.status !== 409) throw new Error("Consent did not fail closed");
  const mandate = pending.body.mandate;
  const approved = await request(`/api/mandates/${mandate.mandate_id}/approve`, {
    method: "POST",
    headers: auth,
  });
  if (approved.status !== 200) throw new Error("Mandate approval failed");

  const crossOrder = await request("/api/checkout/create-order", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      product_id: product.id,
      user_confirmed: true,
      mandate_id: mandate.mandate_id,
      order_id: "different-order-for-binding-test",
    }),
  });
  if (crossOrder.status !== 400) {
    throw new Error("Mandate was accepted for a different order");
  }

  const created = await request("/api/checkout/create-order", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      product_id: product.id,
      user_confirmed: true,
      mandate_id: mandate.mandate_id,
      order_id: mandate.proposed_action.order_id,
    }),
  });
  if (created.status !== 200) throw new Error("Approved mandate could not execute");

  const wrongProduct = merchant.body.products.find(
    (item) => item.id !== product.id && item.inventory > 0
  );
  const mismatch = await request("/api/checkout/create-order", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      product_id: wrongProduct.id,
      user_confirmed: true,
      mandate_id: mandate.mandate_id,
      order_id: mandate.proposed_action.order_id,
    }),
  });
  if (mismatch.status !== 400) throw new Error("Mandate was reusable for another product");

  const invalidWebhook = await request("/api/webhooks/razorpay", {
    method: "POST",
    headers: { "x-razorpay-signature": "invalid", "x-razorpay-event-id": "evt-bad" },
    body: "{}",
  });
  if (invalidWebhook.status !== 401) throw new Error("Invalid webhook signature accepted");

  const webhookPayload = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_tier1_smoke",
          order_id: created.body.razorpay.id,
          amount: created.body.razorpay.amount,
          currency: "INR",
        },
      },
    },
  };
  const raw = JSON.stringify(webhookPayload);
  const signature = crypto
    .createHmac("sha256", "demo-webhook-secret")
    .update(raw)
    .digest("hex");
  const webhookHeaders = {
    "x-razorpay-signature": signature,
    "x-razorpay-event-id": "evt-tier1-valid",
  };
  const validWebhook = await request("/api/webhooks/razorpay", {
    method: "POST",
    headers: webhookHeaders,
    body: raw,
  });
  if (validWebhook.status !== 200) throw new Error("Valid webhook rejected");
  const afterWebhook = await request("/api/merchant");
  const inventoryAfterWebhook = afterWebhook.body.products.find(
    (item) => item.id === product.id
  ).inventory;
  if (inventoryAfterWebhook !== product.inventory - 1) {
    throw new Error("Valid paid webhook did not settle inventory exactly once");
  }
  const replay = await request("/api/webhooks/razorpay", {
    method: "POST",
    headers: webhookHeaders,
    body: raw,
  });
  if (replay.status !== 200 || !replay.body.duplicate) {
    throw new Error("Duplicate webhook was not a no-op");
  }
  const afterReplay = await request("/api/merchant");
  const inventoryAfterReplay = afterReplay.body.products.find(
    (item) => item.id === product.id
  ).inventory;
  if (inventoryAfterReplay !== inventoryAfterWebhook) {
    throw new Error("Duplicate paid webhook changed inventory twice");
  }

  const audit = await request("/api/audit?verify=true&limit=1000");
  if (audit.body.chain_verification?.valid !== true) {
    throw new Error("Audit chain verification failed");
  }
  console.log(
    JSON.stringify(
      {
        unauthenticated: unauthenticated.status,
        oversized_catalog: oversizedCatalog.status,
        missing_policy_input: invalidPolicy.status,
        forged_identity: forgedIdentity.status,
        invalid_intent: invalidIntent.status,
        terminal_mandate_reject: lifecycleReject.status,
        pending_consent: pending.status,
        mandate_mismatch: mismatch.status,
        invalid_webhook: invalidWebhook.status,
        webhook_replay: replay.body.duplicate,
        inventory_once: true,
        audit_chain: audit.body.chain_verification.valid,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

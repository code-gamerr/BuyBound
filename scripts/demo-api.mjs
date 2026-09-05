#!/usr/bin/env node
/**
 * Tier 0 smoke test — governance kernel + failure recovery.
 * Usage: npm run dev → npm run demo:api
 */
const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const apiKey = process.env.AGENT_API_KEY || "demo-agent-key";
const authHeaders = { "x-api-key": apiKey };
const jsonHeaders = { "Content-Type": "application/json", ...authHeaders };

async function main() {
  console.log("Reset merchant…");
  await fetch(`${base}/api/merchant`, { method: "DELETE", headers: authHeaders });

  console.log("Agent catalog feed…");
  const catalog = await fetch(`${base}/agent/catalog.json`).then((r) => r.json());
  console.log("Catalog SKUs:", catalog.count);

  console.log("Policy BLOCK mandate (₹800 discount)…");
  const blocked = await fetch(`${base}/api/mandates`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      agent_id: "offer_agent_v1",
      scope: "discount",
      proposed_action: { type: "discount", amount: 800, currency: "INR" },
    }),
  }).then((r) => r.json());
  console.log("Blocked:", blocked.mandate?.policy_result, blocked.mandate?.reason);
  if (blocked.mandate?.policy_result !== "BLOCK") {
    throw new Error("Over-limit discount was not blocked");
  }

  console.log("Policy ALLOW mandate (₹350) + approve…");
  const allowed = await fetch(`${base}/api/mandates`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({
      agent_id: "offer_agent_v1",
      scope: "discount",
      proposed_action: { type: "discount", amount: 350, currency: "INR" },
    }),
  }).then((r) => r.json());
  if (allowed.mandate?.mandate_id) {
    const approval = await fetch(`${base}/api/mandates/${allowed.mandate.mandate_id}/approve`, {
      method: "POST",
      headers: authHeaders,
    });
    if (!approval.ok) throw new Error("Approved mandate could not execute");
  }
  console.log("Approved mandate:", allowed.mandate?.mandate_id);

  console.log("Run demo pipeline (400 intents)…");
  const demo = await fetch(`${base}/api/demo/run`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ intent_count: 400, phase: "full" }),
  }).then((r) => r.json());
  console.log("Win rate before→after:", demo.comparison ?? demo.growth_report?.simulation);
  const comparison = demo.comparison ?? demo.growth_report?.simulation;
  if (!comparison || comparison.before_win_rate <= 0) {
    throw new Error("Baseline win rate must be nonzero");
  }
  if (comparison.after_win_rate <= comparison.before_win_rate) {
    throw new Error("Treatment must show a measurable simulated delta");
  }
  const boundedProposal = demo.optimizations?.find(
    (action) => action.proposed_discount === 350
  );
  if (boundedProposal?.executed) {
    throw new Error("Consent-gated growth action was auto-executed");
  }

  console.log("Checkout forced failure + retry…");
  const merchant = await fetch(`${base}/api/merchant`).then((r) => r.json());
  const shoe =
    merchant.products?.find(
      (p) =>
        p.category === "running_shoes" &&
        p.inventory > 0 &&
        p.delivery_days != null
    ) ?? merchant.products?.[0];

  const createBody = {
    product_id: shoe.id,
    user_confirmed: true,
    include_upsell: true,
    force_fail: true,
  };
  let created = await fetch(`${base}/api/checkout/create-order`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify(createBody),
  }).then((r) => r.json());
  if (created.mandate) {
    await fetch(`${base}/api/mandates/${created.mandate.mandate_id}/approve`, {
      method: "POST",
      headers: authHeaders,
    });
    created = await fetch(`${base}/api/checkout/create-order`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        ...createBody,
        mandate_id: created.mandate.mandate_id,
        order_id: created.mandate.proposed_action.order_id,
      }),
    }).then((r) => r.json());
  }
  if (created.error) throw new Error(created.error);

  const failed = await fetch(`${base}/api/checkout/pay`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ order_id: created.order.id, force_fail: true }),
  }).then((r) => r.json());
  console.log("Forced fail:", failed.ok, failed.failure_reason, failed.classification?.class);
  if (failed.ok || failed.classification?.class !== "transient") {
    throw new Error("Forced payment failure was not classified as transient");
  }

  let retry = await fetch(`${base}/api/checkout/retry`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ order_id: created.order.id, user_confirmed: true }),
  }).then((r) => r.json());
  if (retry.mandate) {
    const retryApproval = await fetch(`${base}/api/mandates/${retry.mandate.mandate_id}/approve`, {
      method: "POST",
      headers: authHeaders,
    });
    if (!retryApproval.ok) throw new Error("Retry mandate approval failed");
    retry = await fetch(`${base}/api/checkout/retry`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        order_id: created.order.id,
        mandate_id: retry.mandate.mandate_id,
        user_confirmed: true,
      }),
    }).then((r) => r.json());
  }
  console.log("Retry:", retry.ok, retry.payment_id || retry.reason);
  if (!retry.ok) throw new Error(`Retry did not recover payment: ${retry.reason}`);
  const duplicateRetry = await fetch(`${base}/api/checkout/retry`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ order_id: created.order.id, user_confirmed: true }),
  });
  if (duplicateRetry.ok) {
    throw new Error("Paid order accepted a duplicate retry");
  }

  console.log("Audit chain verification…");
  const audit = await fetch(`${base}/api/audit?verify=true&limit=1000`).then((r) =>
    r.json()
  );
  console.log("Chain valid:", audit.chain_verification?.valid);
  if (!audit.chain_verification?.valid) throw new Error("Audit chain verification failed");
  if (!audit.audit?.some((event) => event.event_type === "offer.propensity_scored")) {
    throw new Error("Propensity scoring audit event is missing");
  }

  console.log("Done — Tier 0 smoke passed.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

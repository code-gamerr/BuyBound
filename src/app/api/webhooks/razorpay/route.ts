import { NextResponse } from "next/server";
import { applyPaymentWebhook } from "@/lib/checkout";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { updateState } from "@/lib/store";
import { appendAudit } from "@/lib/audit";

/** Razorpay webhook — source of truth for payment status. */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature =
    req.headers.get("x-razorpay-signature") ??
    req.headers.get("X-Razorpay-Signature") ??
    "";
  const eventId =
    req.headers.get("x-razorpay-event-id") ??
    req.headers.get("X-Razorpay-Event-Id") ??
    "";

  if (!eventId) {
    return NextResponse.json({ error: "Webhook event ID required" }, { status: 400 });
  }
  if (!verifyWebhookSignature(rawBody, signature)) {
    await updateState((state) => {
      appendAudit(state, {
        agent_id: "webhook_handler",
        agent_version: "1.0.0",
        event_type: "security.webhook_signature_invalid",
        reason: "Rejected webhook with invalid Razorpay signature",
        policy_checked: true,
        policy_result: "BLOCKED",
        failure_code: "invalid_webhook_signature",
        final_result: "rejected",
        meta: { webhook_event_id: eventId },
      });
      return state;
    });
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const event = payload.event as string | undefined;
  const knownStatus =
    event === "payment.captured"
      ? "paid"
      : event === "payment.failed"
        ? "failed"
        : null;
  const paymentPayload = (payload.payload as Record<string, unknown>)?.payment;
  const paymentEntity =
    paymentPayload &&
    typeof paymentPayload === "object" &&
    "entity" in paymentPayload
      ? (paymentPayload as { entity: Record<string, unknown> }).entity
      : paymentPayload;

  if (!knownStatus) {
    await updateState((state) => {
      if (!state.processed_webhook_events?.includes(eventId)) {
        state.processed_webhook_events ??= [];
        state.processed_webhook_events.push(eventId);
        appendAudit(state, {
          agent_id: "webhook_handler",
          agent_version: "1.0.0",
          event_type: "payment.webhook_ignored",
          reason: `Unrecognized Razorpay event: ${event ?? "missing"}`,
          policy_checked: true,
          policy_result: "BLOCKED",
          final_result: "no_state_change",
          meta: { webhook_event_id: eventId },
        });
      }
      return state;
    });
    return NextResponse.json({ received: true, skipped: true });
  }
  if (!paymentEntity || typeof paymentEntity !== "object") {
    return NextResponse.json({ error: "Payment entity required" }, { status: 400 });
  }

  const entity = paymentEntity as Record<string, unknown>;
  const orderId = String(entity.order_id ?? "");
  const paymentId = String(entity.id ?? "");
  let applied:
    | ReturnType<typeof applyPaymentWebhook>
    | undefined;
  const result = await updateState((state) => {
    applied = applyPaymentWebhook(state, {
      event_id: eventId,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      status: knownStatus,
      failure_reason: String(entity.error_description ?? "payment_timeout"),
      amount_paise:
        typeof entity.amount === "number" ? entity.amount : Number.NaN,
      currency: typeof entity.currency === "string" ? entity.currency : undefined,
    });
    return state;
  });

  if (!applied?.ok) {
    const deferred =
      applied && "deferred" in applied && applied.deferred === true;
    return NextResponse.json(
      {
        error: deferred
          ? "Webhook deferred until local order persistence completes"
          : applied?.reason ?? "Webhook rejected",
        deferred,
      },
      { status: deferred ? 202 : 409 }
    );
  }
  if ("duplicate" in applied && applied.duplicate) {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  return NextResponse.json({ ok: true, merchant_id: result.merchant_id });
}

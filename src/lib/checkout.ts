import { randomUUID } from "crypto";
import { appendAudit } from "./audit";
import {
  assertMandateExecutable,
  assertMandateMatches,
  createMandate,
  markMandateExecuted,
} from "./mandates";
import { evaluatePolicy } from "./policy-engine";
import {
  canRetryUnderPolicy,
  classifyPaymentFailure,
} from "./failure-classifier";
import {
  createDemoPayment,
  captureRazorpayPayment,
  createRazorpayOrder,
  fetchRazorpayOrder,
  fetchRazorpayOrderPayments,
  paymentMode,
  verifyPaymentSignature,
} from "./razorpay";
import type {
  MerchantState,
  OrderRecord,
  PaymentAttempt,
  PaymentWebhookPayload,
} from "./types";

const ABANDON_AFTER_MS = 15 * 60 * 1000;

type OrderStatus = OrderRecord["status"];

const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  created: ["payment_pending", "paid", "failed", "abandoned"],
  payment_pending: ["paid", "failed", "abandoned"],
  attempted: ["payment_pending", "paid", "failed"],
  failed: ["retrying", "paid", "terminal"],
  retrying: ["payment_pending", "paid", "failed"],
  paid: [],
  aborted: [],
  abandoned: [],
  terminal: [],
};

export function transitionOrder(order: OrderRecord, next: OrderStatus): void {
  if (order.status === next) return;
  if (!ORDER_TRANSITIONS[order.status].includes(next)) {
    throw new Error(`Illegal order transition ${order.status} → ${next}`);
  }
  order.status = next;
  order.updated_at = new Date().toISOString();
}

export async function createCheckoutOrder(
  state: MerchantState,
  params: {
    product_id: string;
    buyer_intent: string;
    user_confirmed: boolean;
    include_upsell?: boolean;
    force_fail?: boolean;
    cart_id?: string;
    cart_items?: Array<{
      product_id: string;
      quantity: number;
      unit_price: number;
    }>;
    mandate_id?: string;
    order_id?: string;
    idempotency_key?: string;
  }
) {
  const product = state.products.find((p) => p.id === params.product_id);
  if (!product) throw new Error("Product not found");
  if (product.inventory <= 0) throw new Error("Inventory unavailable");
  const orderItems = params.cart_items ?? [
    { product_id: product.id, quantity: 1, unit_price: product.price },
  ];
  for (const item of orderItems) {
    const itemProduct = state.products.find((candidate) => candidate.id === item.product_id);
    if (
      !itemProduct ||
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > itemProduct.inventory ||
      item.unit_price !== itemProduct.price
    ) {
      throw new Error("Cart item is invalid or inventory is unavailable");
    }
  }
  const requestFingerprint = JSON.stringify({
    product_id: params.product_id,
    cart_items: orderItems,
    buyer_intent: params.buyer_intent,
    include_upsell: Boolean(params.include_upsell),
    force_fail: Boolean(params.force_fail),
  });
  if (params.idempotency_key) {
    const existing = state.orders.find(
      (order) => order.idempotency_key === params.idempotency_key
    );
    if (existing) {
      if (existing.product_id !== params.product_id) {
        throw new Error("Idempotency key was reused for a different product");
      }
      if (
        existing.idempotency_fingerprint &&
        existing.idempotency_fingerprint !== requestFingerprint
      ) {
        throw new Error("Idempotency key was reused for different checkout parameters");
      }
      return {
        order: existing,
        razorpay: {
          id: existing.razorpay_order_id,
          amount: existing.amount * 100,
          currency: existing.currency,
          mock: existing.razorpay_order_id.startsWith("order_demo_"),
        },
        upsell_id: existing.upsell_product_id,
        mandate_id: existing.mandate_id,
      };
    }
  }

  const offer = state.offers.find(
    (item) =>
      item.product_id === product.id &&
      item.active &&
      new Date(item.expires_at).getTime() > Date.now()
  );
  let discount = offer?.discount ?? 0;
  let upsellId: string | undefined;

  if (params.include_upsell) {
    const bundle = state.bundles.find((b) => b.active && b.product_ids.includes(product.id));
    const bundledProductId = bundle?.product_ids.find((id) => id !== product.id);
    const bundledProduct = bundledProductId
      ? state.products.find((item) => item.id === bundledProductId)
      : undefined;
    if (bundle && bundledProduct && bundledProduct.inventory > 0) {
      discount += bundle.discount;
      upsellId = bundledProduct.id;
    }
  }

  const amount =
    orderItems.reduce((total, item) => total + item.unit_price * item.quantity, 0) +
    (upsellId ? (state.products.find((p) => p.id === upsellId)?.price ?? 0) : 0);
  const payable = Math.max(100, amount - discount);
  const localOrderId = params.order_id ?? randomUUID();

  // Mandate gate — every discount/order must pass governance kernel first
  let mandateId = params.mandate_id;
  const proposedAction =
    discount > 0
      ? {
          type: "discount" as const,
          amount: discount,
          currency: "INR" as const,
          product_id: product.id,
          order_id: localOrderId,
        }
      : {
          type: "order" as const,
          order_total: payable,
          currency: "INR" as const,
          product_id: product.id,
          order_id: localOrderId,
        };

  if (!mandateId) {
    const mandate = createMandate(state, {
      agent_id: "checkout_agent",
      scope: discount > 0 ? "discount" : "order",
      proposed_action: proposedAction,
    });
    mandateId = mandate.mandate_id;

    if (mandate.policy_result === "BLOCK") {
      throw new Error(`Policy blocked checkout: ${mandate.reason}`);
    }
    if (mandate.requires_confirmation) {
      return { pending_mandate: mandate };
    }
    assertMandateExecutable(mandate, state);
  } else if (mandateId) {
    const mandate = state.mandates.find((m) => m.mandate_id === mandateId);
    if (!mandate) throw new Error("Mandate not found");
    assertMandateMatches(
      mandate,
      discount > 0 ? "discount" : "order",
      proposedAction
    );
    assertMandateExecutable(mandate, state);
  }

  const policy = evaluatePolicy(
    state.policy,
    discount > 0 ? "offer_discount" : "create_order",
    {
    discount,
    order_value: payable,
    campaign_spend: state.campaign_spend,
    user_confirmed: params.user_confirmed,
    }
  );

  appendAudit(state, {
    agent_id: "checkout_agent",
    agent_version: "1.0.0",
    event_type: "checkout.policy_check",
    buyer_intent: params.buyer_intent,
    product_selected: product.id,
    reason: "Validate order against merchant policy before Razorpay order create",
    policy_checked: true,
    policy_result: policy.result,
    discount,
    mandate_id: mandateId,
    meta: { policy_reason: policy.reason, payable, payment_mode: paymentMode() },
  });

  if (policy.result === "BLOCKED") {
    throw new Error(`Policy blocked checkout: ${policy.reason}`);
  }
  if (policy.result === "NEEDS_APPROVAL" && !params.user_confirmed) {
    throw new Error(`User confirmation required: ${policy.reason}`);
  }

  const idempotency_key =
    params.idempotency_key ?? `${mandateId ?? localOrderId}:attempt:0`;

  const rzp = await createRazorpayOrder({
    amountPaise: payable * 100,
    receipt: `rcpt_${randomUUID().slice(0, 8)}`,
    idempotency_key,
    notes: {
      merchant_id: state.merchant_id,
      product_id: product.id,
      intent: params.buyer_intent.slice(0, 100),
      mandate_id: mandateId ?? "",
    },
  });

  const order: OrderRecord = {
    id: localOrderId,
    razorpay_order_id: rzp.id,
    product_id: product.id,
    amount: payable,
    discount,
    currency: "INR",
    status: "created",
    retries: 0,
    buyer_intent: params.buyer_intent,
    offer_id: offer?.id,
    upsell_product_id: upsellId,
    order_items: orderItems,
    cart_id: params.cart_id,
    mandate_id: mandateId,
    idempotency_key,
    idempotency_fingerprint: requestFingerprint,
    audit_trail_ids: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    force_fail: params.force_fail,
  };

  const createdEvent = appendAudit(state, {
    agent_id: "checkout_agent",
    agent_version: "1.0.0",
    event_type: "order.created",
    buyer_intent: params.buyer_intent,
    product_selected: product.id,
    reason: "Razorpay order created",
    policy_checked: true,
    policy_result: "APPROVED",
    discount,
    order_id: rzp.id,
    mandate_id: mandateId,
    payment_status: "created",
    final_result: rzp.mock ? "demo_order" : "live_test_order",
    meta: {
      mock: rzp.mock,
      payment_mode: paymentMode(),
      upsell_id: upsellId,
      idempotency_key,
    },
  });
  order.audit_trail_ids.push(createdEvent.id);
  state.orders.unshift(order);
  state.demo_phase = "transacted";

  if (mandateId) markMandateExecuted(state, mandateId);
  const deferred = state.pending_webhooks?.filter(
    (event) => event.razorpay_order_id === order.razorpay_order_id
  ) ?? [];
  if (deferred.length > 0) {
    state.pending_webhooks = state.pending_webhooks?.filter(
      (event) => event.razorpay_order_id !== order.razorpay_order_id
    );
    for (const event of deferred) {
      applyPaymentWebhook(state, event);
    }
  }

  return { order, razorpay: rzp, upsell_id: upsellId, mandate_id: mandateId };
}

export async function attemptPayment(
  state: MerchantState,
  orderId: string,
  opts: {
    force_fail?: boolean;
    payment_id?: string;
    signature?: string;
    payment_attempt_id?: string;
  } = {}
) {
  const order = state.orders.find((o) => o.id === orderId || o.razorpay_order_id === orderId);
  if (!order) throw new Error("Order not found");
  if (order.status === "paid") throw new Error("Order is already paid");
  if (!["created", "payment_pending", "retrying"].includes(order.status)) {
    throw new Error(`Payment attempt is not valid from ${order.status} state`);
  }
  state.payment_attempts ??= [];
  const activeAttempt = state.payment_attempts.find(
    (attempt) => attempt.order_id === order.id && attempt.status === "pending"
  );
  if (activeAttempt) {
    if (activeAttempt.payment_attempt_id !== opts.payment_attempt_id) {
      throw new Error("A payment attempt is already in progress for this order");
    }
    return {
      ok: true as const,
      pending_webhook: true as const,
      order,
      payment_id: activeAttempt.provider_payment_id,
    };
  }
  const paymentAttemptId =
    opts.payment_attempt_id ??
    `${order.mandate_id ?? order.id}:attempt:${order.retries}`;
  const attemptIdempotencyKey =
    `${order.mandate_id ?? order.id}:attempt:${order.retries}`;
  const attempt: PaymentAttempt = {
    payment_attempt_id: paymentAttemptId,
    order_id: order.id,
    idempotency_key: attemptIdempotencyKey,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  state.payment_attempts.push(attempt);
  order.payment_attempt_id = paymentAttemptId;
  order.updated_at = new Date().toISOString();

  const shouldFail = opts.force_fail ?? order.force_fail ?? false;

  transitionOrder(order, "payment_pending");
  if (paymentMode() === "razorpay_test") {
    if (shouldFail) {
      applyPaymentWebhook(state, {
        event_id: `forced:${paymentAttemptId}`,
        razorpay_order_id: order.razorpay_order_id,
        status: "failed",
        failure_reason: "payment_timeout",
        amount_paise: order.amount * 100,
        currency: order.currency,
      });
      return {
        ok: false as const,
        order,
        failure_reason: "payment_timeout",
        classification: classifyPaymentFailure("payment_timeout"),
      };
    }
    if (!opts.payment_id || !opts.signature) {
      transitionOrder(order, "failed");
      const classification = classifyPaymentFailure("payment_credentials_missing");
      order.failure_class = classification.class;
      order.failure_code = "payment_credentials_missing";
      attempt.status = "failed";
      attempt.failure_code = "payment_credentials_missing";
      attempt.completed_at = new Date().toISOString();
      appendAudit(state, {
        agent_id: "checkout_agent",
        agent_version: "1.0.0",
        event_type: "payment.credentials_missing",
        order_id: order.razorpay_order_id,
        reason: classification.reason,
        policy_checked: true,
        policy_result: "BLOCKED",
        failure_code: classification.code,
        final_result: "failed",
        meta: { payment_mode: paymentMode() },
      });
      return {
        ok: false as const,
        order,
        failure_reason: classification.code,
        classification,
      };
    }
    const valid = verifyPaymentSignature({
      orderId: order.razorpay_order_id,
      paymentId: opts.payment_id,
      signature: opts.signature,
    });
    if (!valid) {
      transitionOrder(order, "failed");
      order.failure_class = "terminal";
      order.failure_code = "invalid_payment_signature";
      attempt.status = "failed";
      attempt.failure_code = "invalid_payment_signature";
      attempt.completed_at = new Date().toISOString();
      appendAudit(state, {
        agent_id: "checkout_agent",
        agent_version: "1.0.0",
        event_type: "payment.signature_invalid",
        order_id: order.razorpay_order_id,
        payment_id: opts.payment_id,
        reason: "Razorpay payment signature verification failed",
        policy_checked: true,
        policy_result: "BLOCKED",
        failure_code: "invalid_payment_signature",
        final_result: "payment_rejected",
        meta: { payment_mode: paymentMode() },
      });
      return {
        ok: false as const,
        order,
        failure_reason: "invalid_payment_signature",
        classification: classifyPaymentFailure("invalid_payment_signature"),
      };
    }
    try {
      await captureRazorpayPayment({
        paymentId: opts.payment_id,
        amountPaise: order.amount * 100,
        currency: order.currency,
      });
    } catch {
      const classification = classifyPaymentFailure("gateway_error");
      transitionOrder(order, "failed");
      order.failure_class = classification.class;
      order.failure_code = classification.code;
      attempt.status = "failed";
      attempt.failure_code = classification.code;
      attempt.completed_at = new Date().toISOString();
      appendAudit(state, {
        agent_id: "checkout_agent",
        agent_version: "1.0.0",
        event_type: "payment.capture_failed",
        order_id: order.razorpay_order_id,
        payment_id: opts.payment_id,
        reason: classification.reason,
        policy_checked: true,
        policy_result: "APPROVED",
        failure_code: classification.code,
        final_result: "failed",
        meta: { payment_mode: paymentMode() },
      });
      return {
        ok: false as const,
        order,
        failure_reason: classification.code,
        classification,
      };
    }
    appendAudit(state, {
      agent_id: "checkout_agent",
      agent_version: "1.0.0",
      event_type: "payment.capture_requested",
      order_id: order.razorpay_order_id,
      payment_id: opts.payment_id,
      payment_attempt_id: paymentAttemptId,
      reason: "Razorpay capture requested; webhook remains payment source of truth",
      policy_checked: true,
      policy_result: "APPROVED",
      payment_status: "pending_webhook",
      final_result: "awaiting_webhook",
    });
    return {
      ok: true as const,
      pending_webhook: true as const,
      order,
      payment_id: opts.payment_id,
    };
  }

  const result = createDemoPayment(order.razorpay_order_id, shouldFail);

  if (!result.ok) {
    const classification = classifyPaymentFailure(result.failure_reason ?? "payment_timeout");
    transitionOrder(order, "failed");
    order.failure_class = classification.class;
    order.failure_code = classification.code;
    attempt.status = "failed";
    attempt.failure_code = classification.code;
    attempt.completed_at = new Date().toISOString();

    const ev = appendAudit(state, {
      agent_id: "failure_agent",
      agent_version: "1.0.0",
      event_type: "payment.failed",
      buyer_intent: order.buyer_intent,
      product_selected: order.product_id,
      reason: classification.reason,
      policy_checked: true,
      policy_result: "APPROVED",
      discount: order.discount,
      order_id: order.razorpay_order_id,
      mandate_id: order.mandate_id,
      payment_status: "failed",
      failure_reason: result.failure_reason,
      failure_code: classification.code,
      meta: {
        failure_class: classification.class,
        payment_mode: paymentMode(),
      },
      final_result: "failed",
    });
    order.audit_trail_ids.push(ev.id);
    return {
      ok: false as const,
      order,
      failure_reason: result.failure_reason,
      classification,
    };
  }

  const valid = verifyPaymentSignature({
    orderId: order.razorpay_order_id,
    paymentId: result.payment_id!,
    signature: result.signature!,
  });

  if (!valid) {
    transitionOrder(order, "failed");
    attempt.status = "failed";
    attempt.failure_code = "invalid_payment_signature";
    attempt.completed_at = new Date().toISOString();
    appendAudit(state, {
      agent_id: "checkout_agent",
      agent_version: "1.0.0",
      event_type: "payment.signature_invalid",
      order_id: order.razorpay_order_id,
      payment_id: result.payment_id,
      reason: "Demo payment signature verification failed",
      policy_checked: true,
      policy_result: "BLOCKED",
      failure_code: "invalid_payment_signature",
      final_result: "payment_rejected",
      meta: { payment_mode: paymentMode() },
    });
    throw new Error("Invalid payment signature");
  }

  order.force_fail = false;
  const settlement = applyPaymentWebhook(state, {
    event_id: `demo:${result.payment_id}`,
    razorpay_order_id: order.razorpay_order_id,
    razorpay_payment_id: result.payment_id,
    status: "paid",
    amount_paise: order.amount * 100,
    currency: order.currency,
  });
  if (!settlement.ok) {
    throw new Error(settlement.reason ?? "Demo payment settlement failed");
  }

  return {
    ok: true as const,
    order: settlement.order,
    payment_id: result.payment_id,
    signature: result.signature,
  };
}

export async function retryPayment(
  state: MerchantState,
  orderId: string,
  opts: {
    user_confirmed?: boolean;
    mandate_id?: string;
    payment_id?: string;
    signature?: string;
  } = {}
) {
  const order = state.orders.find((o) => o.id === orderId || o.razorpay_order_id === orderId);
  if (!order) throw new Error("Order not found");
  if (order.status !== "failed") {
    throw new Error(`Only failed orders can be retried; current state is ${order.status}`);
  }

  const failureCode = order.failure_code ?? "unknown_failure";
  const classification = classifyPaymentFailure(failureCode);

  const retryCheck = canRetryUnderPolicy(
    classification,
    order.retries,
    state.policy.max_payment_retries
  );

  const policy = evaluatePolicy(state.policy, "retry_payment", {
    user_confirmed: opts.user_confirmed === true,
  });

  appendAudit(state, {
    agent_id: "failure_agent",
    agent_version: "1.0.0",
    event_type: "payment.retry_policy_check",
    buyer_intent: order.buyer_intent,
    product_selected: order.product_id,
    reason: retryCheck.reason,
    policy_checked: true,
    policy_result: policy.result,
    order_id: order.razorpay_order_id,
    mandate_id: order.mandate_id,
    failure_reason: failureCode,
    failure_code: classification.code,
    retry_action: retryCheck.allowed ? "retry_allowed" : "retry_blocked",
    meta: {
      failure_class: classification.class,
      payment_mode: paymentMode(),
    },
  });

  if (policy.result === "BLOCKED" || !retryCheck.allowed) {
    transitionOrder(order, "terminal");
    appendAudit(state, {
      agent_id: "failure_agent",
      agent_version: "1.0.0",
      event_type: "payment.aborted",
      order_id: order.razorpay_order_id,
      reason: policy.result === "BLOCKED" ? policy.reason : retryCheck.reason,
      policy_checked: true,
      policy_result: "BLOCKED",
      final_result: "safely_aborted",
    });
    return {
      ok: false as const,
      order,
      reason: policy.result === "BLOCKED" ? policy.reason : retryCheck.reason,
    };
  }

  const retryMandate = opts.mandate_id
    ? state.mandates.find((item) => item.mandate_id === opts.mandate_id)
    : createMandate(state, {
        agent_id: "failure_agent",
        scope: "payment_retry",
        proposed_action: {
          type: "payment_retry",
          order_id: order.id,
        },
      });
  if (!retryMandate) throw new Error("Retry mandate not found");
  if (opts.mandate_id) {
    assertMandateMatches(retryMandate, "payment_retry", {
      type: "payment_retry",
      order_id: order.id,
    });
  }
  if (retryMandate.policy_result === "BLOCK") {
    transitionOrder(order, "terminal");
    return {
      ok: false as const,
      order,
      reason: retryMandate.reason,
    };
  }
  if (
    retryMandate.requires_confirmation &&
    retryMandate.user_approval_status !== "approved"
  ) {
    return {
      ok: false as const,
      order,
      reason: "User confirmation required for payment retry",
      mandate: retryMandate,
    };
  }
  assertMandateMatches(retryMandate, "payment_retry", {
    type: "payment_retry",
    order_id: order.id,
  });
  assertMandateExecutable(retryMandate, state);
  order.retry_mandate_id = retryMandate.mandate_id;
  markMandateExecuted(state, retryMandate.mandate_id);

  order.retries += 1;
  order.force_fail = false;
  transitionOrder(order, "retrying");

  appendAudit(state, {
    agent_id: "failure_agent",
    agent_version: "1.0.0",
    event_type: "payment.retry",
    order_id: order.razorpay_order_id,
    reason: "Retry allowed by classifier + policy",
    policy_checked: true,
    policy_result: "APPROVED",
    retry_action: `retry_${order.retries}`,
    mandate_id: retryMandate.mandate_id,
  });

  return attemptPayment(state, order.id, {
    force_fail: false,
    payment_id: opts.payment_id,
    signature: opts.signature,
  });
}

export async function reconcilePaymentStatus(state: MerchantState, orderId: string) {
  const order = state.orders.find(
    (item) => item.id === orderId || item.razorpay_order_id === orderId
  );
  if (!order) return { ok: false as const, reason: "order_not_found" };
  const remote = await fetchRazorpayOrder(order.razorpay_order_id);
  if (!remote) {
    return { ok: false as const, reason: "reconciliation_unavailable_in_demo_mode" };
  }
  if (remote.status !== "paid") {
    if (
      ["payment_pending", "created"].includes(order.status) &&
      Date.now() - new Date(order.created_at).getTime() >= ABANDON_AFTER_MS
    ) {
      transitionOrder(order, "abandoned");
      order.updated_at = new Date().toISOString();
      appendAudit(state, {
        agent_id: "reconciliation_agent",
        agent_version: "1.0.0",
        event_type: "payment.abandoned",
        order_id: order.razorpay_order_id,
        reason: "Payment remained unresolved beyond the abandonment window",
        policy_checked: true,
        policy_result: "BLOCKED",
        final_result: "abandoned",
      });
      return { ok: true as const, reconciled: false as const, order };
    }
    appendAudit(state, {
      agent_id: "reconciliation_agent",
      agent_version: "1.0.0",
      event_type: "payment.reconciliation_checked",
      order_id: order.razorpay_order_id,
      reason: `Provider status ${remote.status}; no paid transition applied`,
      policy_checked: true,
      policy_result: "APPROVED",
      final_result: "no_state_change",
    });
    return { ok: true as const, reconciled: false as const, order };
  }
  const payments = await fetchRazorpayOrderPayments(order.razorpay_order_id);
  const paidPayment = payments.find(
    (payment) => payment.status === "captured" || payment.status === "authorized"
  );
  return applyPaymentWebhook(state, {
    event_id: `reconcile:${order.razorpay_order_id}:${remote.status}`,
    razorpay_order_id: order.razorpay_order_id,
    razorpay_payment_id: order.payment_id ?? paidPayment?.id,
    status: "paid",
    amount_paise: Number(remote.amount),
    currency: String(remote.currency ?? order.currency),
  });
}

/** Webhook is source of truth for payment status (not sync API response). */
export function applyPaymentWebhook(
  state: MerchantState,
  payload: PaymentWebhookPayload
) {
  if (!state.processed_webhook_events) state.processed_webhook_events = [];
  if (state.processed_webhook_events.includes(payload.event_id)) {
    return { ok: true as const, duplicate: true as const };
  }

  const order = state.orders.find((o) => o.razorpay_order_id === payload.razorpay_order_id);
  if (!order) {
    state.pending_webhooks ??= [];
    if (
      !state.pending_webhooks.some(
        (event) => event.event_id === payload.event_id
      )
    ) {
      state.pending_webhooks.push({
        ...payload,
        received_at: new Date().toISOString(),
      });
    }
    appendAudit(state, {
      agent_id: "webhook_handler",
      agent_version: "1.0.0",
      event_type: "payment.webhook_deferred",
      reason: "Webhook received before local order persistence",
      policy_checked: true,
      policy_result: "BLOCKED",
      final_result: "no_state_change",
      meta: { webhook_event_id: payload.event_id },
    });
    return { ok: false as const, deferred: true as const, reason: "order_not_found" };
  }
  if (
    payload.amount_paise === undefined ||
    !Number.isFinite(payload.amount_paise) ||
    !payload.currency
  ) {
    appendAudit(state, {
      agent_id: "webhook_handler",
      agent_version: "1.0.0",
      event_type: "payment.webhook_rejected",
      order_id: order.razorpay_order_id,
      reason: "Webhook amount and currency are required",
      policy_checked: true,
      policy_result: "BLOCKED",
      final_result: "no_state_change",
      meta: { webhook_event_id: payload.event_id },
    });
    return { ok: false as const, reason: "amount_currency_required" };
  }
  if (
    payload.amount_paise !== order.amount * 100
  ) {
    appendAudit(state, {
      agent_id: "webhook_handler",
      agent_version: "1.0.0",
      event_type: "payment.webhook_rejected",
      order_id: order.razorpay_order_id,
      reason: "Webhook amount does not match order",
      policy_checked: true,
      policy_result: "BLOCKED",
      final_result: "no_state_change",
      meta: { webhook_event_id: payload.event_id },
    });
    return { ok: false as const, reason: "amount_mismatch" };
  }
  if (payload.currency && payload.currency !== order.currency) {
    appendAudit(state, {
      agent_id: "webhook_handler",
      agent_version: "1.0.0",
      event_type: "payment.webhook_rejected",
      order_id: order.razorpay_order_id,
      reason: "Webhook currency does not match order",
      policy_checked: true,
      policy_result: "BLOCKED",
      final_result: "no_state_change",
      meta: { webhook_event_id: payload.event_id },
    });
    return { ok: false as const, reason: "currency_mismatch" };
  }

  const mandate = order.mandate_id
    ? state.mandates.find((item) => item.mandate_id === order.mandate_id)
    : undefined;
  if (mandate) {
    const authorizedAmount =
      mandate.proposed_action.type === "discount"
        ? order.amount + order.discount
        : mandate.proposed_action.type === "order"
          ? mandate.proposed_action.order_total
          : undefined;
    if (
      authorizedAmount !== undefined &&
      (mandate.proposed_action.type === "discount"
        ? mandate.proposed_action.amount !== order.discount
        : authorizedAmount !== order.amount)
    ) {
      appendAudit(state, {
        agent_id: "webhook_handler",
        agent_version: "1.0.0",
        event_type: "payment.webhook_rejected",
        order_id: order.razorpay_order_id,
        mandate_id: mandate.mandate_id,
        reason: "Charged amount does not match the approved mandate",
        policy_checked: true,
        policy_result: "BLOCKED",
        final_result: "no_state_change",
        meta: {
          webhook_event_id: payload.event_id,
          charged_amount: payload.amount_paise / 100,
          order_amount: order.amount,
        },
      });
      return { ok: false as const, reason: "mandate_amount_mismatch" };
    }
  }

  if (["terminal", "aborted", "abandoned"].includes(order.status)) {
    appendAudit(state, {
      agent_id: "webhook_handler",
      agent_version: "1.0.0",
      event_type: "payment.webhook_rejected",
      order_id: order.razorpay_order_id,
      reason: "Webhook cannot transition a terminal order",
      policy_checked: true,
      policy_result: "BLOCKED",
      final_result: "no_state_change",
      meta: { webhook_event_id: payload.event_id },
    });
    state.processed_webhook_events.push(payload.event_id);
    return { ok: false as const, reason: "illegal_state_transition" };
  }

  state.processed_webhook_events.push(payload.event_id);

  if (payload.status === "paid") {
    if (order.status === "paid") {
      return { ok: true as const, duplicate: true as const, order };
    }
    transitionOrder(order, "paid");
    order.payment_id = payload.razorpay_payment_id;
    const attempt = state.payment_attempts?.find(
      (item) =>
        item.order_id === order.id &&
        (item.status === "pending" || item.provider_payment_id === payload.razorpay_payment_id)
    );
    if (attempt) {
      attempt.status = "succeeded";
      attempt.provider_payment_id = payload.razorpay_payment_id;
      attempt.completed_at = new Date().toISOString();
    } else if (state.payment_attempts) {
      state.payment_attempts.push({
        payment_attempt_id: randomUUID(),
        order_id: order.id,
        provider_payment_id: payload.razorpay_payment_id,
        status: "succeeded",
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      });
    }
    const event = appendAudit(state, {
      agent_id: "webhook_handler",
      agent_version: "1.0.0",
      event_type: "payment.webhook_paid",
      order_id: order.razorpay_order_id,
      payment_attempt_id: order.payment_attempt_id,
      payment_id: payload.razorpay_payment_id,
      reason: "Webhook confirmed payment (source of truth)",
      policy_checked: true,
      policy_result: "APPROVED",
      final_result: "paid",
      meta: { payment_mode: paymentMode(), webhook_event_id: payload.event_id },
    });
    order.audit_trail_ids.push(event.id);
    if (!order.inventory_adjusted) {
      const items = order.order_items ?? [
        { product_id: order.product_id, quantity: 1, unit_price: order.amount + order.discount },
      ];
      for (const item of items) {
        const itemProduct = state.products.find((p) => p.id === item.product_id);
        if (itemProduct) {
          itemProduct.inventory = Math.max(0, itemProduct.inventory - item.quantity);
        }
      }
      if (order.upsell_product_id && !items.some((item) => item.product_id === order.upsell_product_id)) {
        const upsell = state.products.find((item) => item.id === order.upsell_product_id);
        if (upsell) upsell.inventory = Math.max(0, upsell.inventory - 1);
      }
      order.inventory_adjusted = true;
    }
    return { ok: true as const, order };
  }

  if (order.status === "paid" || order.status === "terminal") {
    return { ok: false as const, reason: "illegal_state_transition" };
  }
  transitionOrder(order, "failed");
  const classification = classifyPaymentFailure(payload.failure_reason ?? "payment_timeout");
  order.failure_class = classification.class;
  order.failure_code = payload.failure_reason ?? "payment_timeout";
  const attempt = state.payment_attempts?.find(
    (item) => item.order_id === order.id && item.status === "pending"
  );
  if (attempt) {
    attempt.status = "failed";
    attempt.provider_payment_id = payload.razorpay_payment_id;
    attempt.failure_code = classification.code;
    attempt.completed_at = new Date().toISOString();
  }
  const event = appendAudit(state, {
    agent_id: "webhook_handler",
    agent_version: "1.0.0",
    event_type: "payment.webhook_failed",
    order_id: order.razorpay_order_id,
    payment_attempt_id: order.payment_attempt_id,
    reason: classification.reason,
    failure_code: classification.code,
    policy_checked: true,
    policy_result: "APPROVED",
    final_result: "failed",
    meta: { payment_mode: paymentMode(), webhook_event_id: payload.event_id },
  });
  order.audit_trail_ids.push(event.id);
  return { ok: true as const, order, classification };
}

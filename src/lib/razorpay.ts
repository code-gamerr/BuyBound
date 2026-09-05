import Razorpay from "razorpay";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const KEY_ID = process.env.RAZORPAY_KEY_ID ?? "";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET ?? "";
const DEMO_PAYMENT_SECRET =
  process.env.RAZORPAY_DEMO_PAYMENT_SECRET ?? "demo-payment-secret";
const DEMO_WEBHOOK_SECRET =
  process.env.RAZORPAY_DEMO_WEBHOOK_SECRET ?? "demo-webhook-secret";
const LIVE_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
type PaymentMode = "razorpay_test" | "demo";

export function hasRazorpayCredentials(): boolean {
  return Boolean(
    KEY_ID &&
      KEY_SECRET &&
      !KEY_ID.includes("your_") &&
      paymentMode() === "razorpay_test"
  );
}

export function getKeyId(): string {
  return KEY_ID || "rzp_test_demo_key";
}

export function paymentMode(): PaymentMode {
  const configured = process.env.PAYMENT_MODE?.trim().toLowerCase();
  if (configured === "demo") return "demo";
  if (configured === "razorpay_test") return "razorpay_test";
  return KEY_ID && KEY_SECRET && !KEY_ID.includes("your_")
    ? "razorpay_test"
    : "demo";
}

function getClient(): Razorpay | null {
  if (!hasRazorpayCredentials()) return null;
  return new Razorpay({ key_id: KEY_ID, key_secret: KEY_SECRET });
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
  idempotency_key?: string;
}): Promise<{ id: string; amount: number; currency: string; mock: boolean }> {
  const client = getClient();
  const receipt = params.idempotency_key
    ? `idem_${params.idempotency_key.slice(0, 24)}`
    : params.receipt;

  if (!client) {
    return {
      id: `order_demo_${randomBytes(6).toString("hex")}`,
      amount: params.amountPaise,
      currency: params.currency ?? "INR",
      mock: true,
    };
  }

  const order = await client.orders.create({
    amount: params.amountPaise,
    currency: params.currency ?? "INR",
    receipt,
    notes: {
      ...params.notes,
      ...(params.idempotency_key ? { idempotency_key: params.idempotency_key } : {}),
    },
  });

  return {
    id: order.id,
    amount: Number(order.amount),
    currency: order.currency,
    mock: false,
  };
}

export function verifyPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!hasRazorpayCredentials()) {
    const expected = createHmac("sha256", DEMO_PAYMENT_SECRET)
      .update(`${params.orderId}|${params.paymentId}`)
      .digest("hex");
    return secureEqual(expected, params.signature);
  }
  const body = `${params.orderId}|${params.paymentId}`;
  const expected = createHmac("sha256", KEY_SECRET).update(body).digest("hex");
  return secureEqual(expected, params.signature);
}

export function createDemoPayment(orderId: string, forceFail = false) {
  if (forceFail) {
    return {
      ok: false as const,
      failure_reason: "payment_timeout",
      payment_id: undefined,
      signature: undefined,
    };
  }
  const paymentId = `pay_demo_${randomBytes(6).toString("hex")}`;
  return {
    ok: true as const,
    payment_id: paymentId,
    signature: createHmac("sha256", DEMO_PAYMENT_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex"),
    failure_reason: undefined,
  };
}

export function verifyWebhookSignature(
  body: string,
  signature: string,
  secret?: string
): boolean {
  if (paymentMode() === "razorpay_test") {
    if (!LIVE_WEBHOOK_SECRET || !signature) return false;
    return Razorpay.validateWebhookSignature(body, signature, LIVE_WEBHOOK_SECRET);
  }
  const webhookSecret = hasRazorpayCredentials()
    ? LIVE_WEBHOOK_SECRET
    : secret ?? DEMO_WEBHOOK_SECRET;
  if (!signature || !webhookSecret) return false;
  const expected = createHmac("sha256", webhookSecret).update(body).digest("hex");
  return secureEqual(expected, signature);
}

export async function captureRazorpayPayment(params: {
  paymentId: string;
  amountPaise: number;
  currency?: string;
}) {
  const client = getClient();
  if (!client) throw new Error("Razorpay credentials are not configured");
  return client.payments.capture(
    params.paymentId,
    params.amountPaise,
    params.currency ?? "INR"
  );
}

export async function fetchRazorpayOrder(orderId: string) {
  const client = getClient();
  if (!client) return null;
  return client.orders.fetch(orderId);
}

export async function fetchRazorpayOrderPayments(orderId: string): Promise<
  Array<{ id?: string; status?: string }>
> {
  const client = getClient();
  if (!client) return [];
  const response = await client.orders.fetchPayments(orderId);
  return (response.items ?? []).map((payment) => ({
    id: payment.id,
    status: payment.status,
  }));
}

function secureEqual(expected: string, provided: string): boolean {
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  return (
    expectedBytes.length === providedBytes.length &&
    timingSafeEqual(expectedBytes, providedBytes)
  );
}

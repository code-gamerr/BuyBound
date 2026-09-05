/**
 * Payment failure classifier — deterministic, rule-based (not ML).
 * Maps Razorpay/demo failure codes to recovery behavior.
 */

export type FailureClass =
  | "transient"
  | "retryable"
  | "user_action_required"
  | "terminal";

export interface FailureClassification {
  code: string;
  class: FailureClass;
  retry_allowed: boolean;
  reason: string;
}

const RULES: Record<string, Omit<FailureClassification, "code">> = {
  payment_timeout: {
    class: "transient",
    retry_allowed: true,
    reason: "Network/timeout — retry once under policy.max_payment_retries",
  },
  gateway_error: {
    class: "retryable",
    retry_allowed: true,
    reason: "Gateway transient error — retry allowed",
  },
  insufficient_funds: {
    class: "user_action_required",
    retry_allowed: false,
    reason: "Buyer must change payment method — do not auto-retry",
  },
  user_declined: {
    class: "terminal",
    retry_allowed: false,
    reason: "User declined payment — stop and close order",
  },
  card_declined: {
    class: "user_action_required",
    retry_allowed: false,
    reason: "Card declined — surface to user",
  },
  invalid_payment_signature: {
    class: "terminal",
    retry_allowed: false,
    reason: "Payment authenticity check failed — stop and investigate",
  },
  payment_credentials_missing: {
    class: "user_action_required",
    retry_allowed: false,
    reason: "Razorpay payment credentials are required",
  },
};

export function classifyPaymentFailure(failureCode: string): FailureClassification {
  const rule = RULES[failureCode] ?? {
    class: "user_action_required" as FailureClass,
    retry_allowed: false,
    reason: "Unknown failure — require user action until explicitly classified",
  };
  return { code: failureCode, ...rule };
}

export function canRetryUnderPolicy(
  classification: FailureClassification,
  retriesUsed: number,
  maxRetries: number
): { allowed: boolean; reason: string } {
  if (!classification.retry_allowed) {
    return {
      allowed: false,
      reason: `${classification.class}: ${classification.reason}`,
    };
  }
  if (retriesUsed >= maxRetries) {
    return { allowed: false, reason: "Max payment retries exceeded" };
  }
  return { allowed: true, reason: "Retry permitted by classifier and policy" };
}

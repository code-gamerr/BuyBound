import type {
  AllowedAction,
  MerchantPolicy,
  MerchantState,
  OptimizationAction,
} from "./types";

export interface PolicyDecision {
  result: "APPROVED" | "BLOCKED" | "NEEDS_APPROVAL";
  reason: string;
}

export function evaluatePolicy(
  policy: MerchantPolicy,
  action: AllowedAction,
  opts: {
    discount?: number;
    order_value?: number;
    campaign_spend?: number;
    additional_spend?: number;
    user_confirmed?: boolean;
  } = {}
): PolicyDecision {
  if (
    !policy ||
    !Array.isArray(policy.allowed_actions) ||
    !Number.isFinite(policy.max_discount) ||
    !Number.isFinite(policy.max_order_value) ||
    !Number.isFinite(policy.max_campaign_budget) ||
    !Number.isFinite(policy.max_payment_retries) ||
    policy.max_discount < 0 ||
    policy.max_order_value <= 0 ||
    policy.max_campaign_budget < 0 ||
    policy.max_payment_retries < 0
  ) {
    return {
      result: "BLOCKED",
      reason: "Merchant policy is missing or invalid; action fails closed.",
    };
  }
  const amountRequired =
    action === "offer_discount" ||
    action === "add_bundle" ||
    action === "create_order";
  if (
    amountRequired &&
    (action === "create_order"
      ? opts.order_value === undefined
      : opts.discount === undefined)
  ) {
    return {
      result: "BLOCKED",
      reason: `A valid monetary amount is required for action "${action}" (received ${String(
        opts.discount ?? opts.order_value
      )}).`,
    };
  }
  for (const value of [
    opts.discount,
    opts.order_value,
    opts.campaign_spend,
    opts.additional_spend,
  ]) {
    if (value !== undefined && !Number.isFinite(value)) {
      return {
        result: "BLOCKED",
        reason: "Policy input must be a finite number.",
      };
    }
  }
  if (
    [opts.order_value, opts.campaign_spend, opts.additional_spend].some(
      (value) => value !== undefined && value < 0
    )
  ) {
    return {
      result: "BLOCKED",
      reason: "Monetary policy inputs cannot be negative.",
    };
  }
  if (
    opts.order_value !== undefined &&
    opts.order_value <= 0 &&
    action === "create_order"
  ) {
    return {
      result: "BLOCKED",
      reason: "Order value must be greater than zero.",
    };
  }
  if (!policy.allowed_actions.includes(action)) {
    return {
      result: "BLOCKED",
      reason: `Action "${action}" is not in merchant allowed_actions.`,
    };
  }

  if (
    opts.order_value !== undefined &&
    opts.order_value > policy.max_order_value
  ) {
    return {
      result: "BLOCKED",
      reason: `Order value ₹${opts.order_value} exceeds max_order_value ₹${policy.max_order_value}.`,
    };
  }

  if (opts.discount !== undefined) {
    if (
      opts.discount <= 0 &&
      (action === "offer_discount" || action === "add_bundle")
    ) {
      return {
        result: "BLOCKED",
        reason: "Discount must be greater than zero.",
      };
    }
    if (
      (action === "offer_discount" || action === "add_bundle") &&
      opts.discount > policy.max_discount
    ) {
      return {
        result: "BLOCKED",
        reason: `Proposed discount ₹${opts.discount} exceeds max_discount ₹${policy.max_discount}.`,
      };
    }

    const spend =
      (opts.campaign_spend ?? 0) + (opts.additional_spend ?? opts.discount);
    if (
      (action === "offer_discount" || action === "add_bundle") &&
      spend > policy.max_campaign_budget
    ) {
      return {
        result: "BLOCKED",
        reason: `Campaign spend ₹${spend} would exceed budget ₹${policy.max_campaign_budget}.`,
      };
    }

    if (opts.discount > policy.approval_required_above) {
      if (!opts.user_confirmed && policy.requires_user_confirmation) {
        return {
          result: "NEEDS_APPROVAL",
          reason: `Discount ₹${opts.discount} requires approval above ₹${policy.approval_required_above}.`,
        };
      }
    }
  }

  if (
    policy.requires_user_confirmation &&
    (action === "offer_discount" ||
      action === "add_bundle" ||
      action === "create_order") &&
    opts.user_confirmed === false
  ) {
    return {
      result: "NEEDS_APPROVAL",
      reason: "Merchant policy requires user confirmation for this money action.",
    };
  }

  return {
    result: "APPROVED",
    reason: "All policy gates passed.",
  };
}

export function applyPolicyToOptimization(
  state: MerchantState,
  draft: Omit<
    OptimizationAction,
    "id" | "policy_result" | "policy_reason" | "executed"
  > & { user_confirmed?: boolean }
): Omit<OptimizationAction, "id" | "executed"> {
  const decision = evaluatePolicy(state.policy, draft.action, {
    discount: draft.proposed_discount,
    campaign_spend: state.campaign_spend,
    additional_spend: draft.proposed_discount,
    user_confirmed: draft.user_confirmed,
  });

  return {
    agent: draft.agent,
    action: draft.action,
    product_id: draft.product_id,
    proposed_discount: draft.proposed_discount,
    bundle_ids: draft.bundle_ids,
    attribute_fixes: draft.attribute_fixes,
    prefer_product_id: draft.prefer_product_id,
    reason: draft.reason,
    expected_conversion_lift: draft.expected_conversion_lift,
    expected_revenue_lift: draft.expected_revenue_lift,
    target_customer_id: draft.target_customer_id,
    policy_result: decision.result,
    policy_reason: decision.reason,
  };
}

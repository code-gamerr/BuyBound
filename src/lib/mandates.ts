import { createHash, randomUUID } from "crypto";
import { appendAudit } from "./audit";
import { evaluatePolicy } from "./policy-engine";
import type {
  AllowedAction,
  Mandate,
  MandateScope,
  MerchantPolicy,
  MerchantState,
  ProposedAction,
} from "./types";

const MANDATE_TTL_MS = 5 * 60 * 1000;

function mapPolicyResult(
  result: "APPROVED" | "BLOCKED" | "NEEDS_APPROVAL"
): Mandate["policy_result"] {
  if (result === "APPROVED") return "ALLOW";
  if (result === "BLOCKED") return "BLOCK";
  return "NEEDS_APPROVAL";
}

function actionToScope(action: ProposedAction): MandateScope {
  if (action.type === "discount") return "discount";
  if (action.type === "payment_retry") return "payment_retry";
  if (action.type === "bundle") return "bundle";
  return "order";
}

function allowedActionFor(proposed: ProposedAction): AllowedAction {
  switch (proposed.type) {
    case "discount":
      return "offer_discount";
    case "bundle":
      return "add_bundle";
    case "payment_retry":
      return "retry_payment";
    case "order":
      return "create_order";
    default:
      return "offer_discount";
  }
}

function actionHash(
  scope: MandateScope,
  proposedAction: ProposedAction,
  policyVersion: string
): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        scope,
        proposed_action: proposedAction,
        policy_version: policyVersion,
      })
    )
    .digest("hex");
}

function policySnapshotHash(policy: MerchantPolicy): string {
  return createHash("sha256").update(JSON.stringify(policy)).digest("hex");
}

/**
 * Every money-affecting proposal becomes a mandate — a scoped, auditable
 * authorization artifact (AP2-style spending mandate pattern).
 */
export function createMandate(
  state: MerchantState,
  params: {
    agent_id: string;
    scope: MandateScope;
    proposed_action: ProposedAction;
    session_id?: string;
    intent_id?: string;
    model_version?: string;
  }
): Mandate {
  if (actionToScope(params.proposed_action) !== params.scope) {
    throw new Error("Mandate scope does not match proposed action type");
  }
  const numericValue =
    params.proposed_action.type === "discount"
      ? params.proposed_action.amount
      : params.proposed_action.type === "order"
        ? params.proposed_action.order_total
        : params.proposed_action.type === "bundle"
          ? params.proposed_action.discount
          : 1;
  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    throw new Error("Mandate monetary amount must be a positive finite number");
  }

  const orderTotal =
    params.proposed_action.type === "order"
      ? params.proposed_action.order_total
      : undefined;

  const decision = evaluatePolicy(
    state.policy,
    allowedActionFor(params.proposed_action),
    {
      discount:
        params.proposed_action.type === "discount"
          ? params.proposed_action.amount
          : params.proposed_action.type === "bundle"
            ? params.proposed_action.discount
          : undefined,
      order_value: orderTotal,
      campaign_spend: state.campaign_spend,
      additional_spend:
        params.proposed_action.type === "discount"
          ? params.proposed_action.amount
          : params.proposed_action.type === "bundle"
            ? params.proposed_action.discount
            : undefined,
      user_confirmed: false,
    }
  );

  const policy_result = mapPolicyResult(decision.result);
  const requires_confirmation =
    policy_result === "NEEDS_APPROVAL" ||
    (policy_result === "ALLOW" && state.policy?.requires_user_confirmation === true);

  const now = Date.now();
  const policyVersion = state.policy?.version ?? "policy-unknown";
  const policySnapshot = JSON.parse(
    JSON.stringify(state.policy)
  ) as MerchantPolicy;
  const mandate: Mandate = {
    mandate_id: randomUUID(),
    agent_id: params.agent_id,
    merchant_id: state.merchant_id,
    scope: params.scope,
    proposed_action: params.proposed_action,
    policy_result,
    reason: decision.reason,
    action_hash: actionHash(params.scope, params.proposed_action, policyVersion),
    policy_version: policyVersion,
    policy_snapshot: policySnapshot,
    policy_snapshot_hash: policySnapshotHash(policySnapshot),
    model_version: params.model_version,
    requires_confirmation,
    user_approval_status:
      policy_result === "BLOCK"
        ? "not_applicable"
        : requires_confirmation
          ? "pending"
          : "approved",
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + MANDATE_TTL_MS).toISOString(),
    session_id: params.session_id,
    intent_id: params.intent_id,
    executed: false,
  };

  state.mandates.unshift(mandate);
  state.mandates = state.mandates.slice(0, 200);

  appendAudit(state, {
    agent_id: params.agent_id,
    agent_version: "1.0.0",
    event_type: "mandate.created",
    reason: mandate.reason,
    policy_checked: true,
    policy_result: mandate.policy_result,
    mandate_id: mandate.mandate_id,
    session_id: params.session_id,
    meta: {
      scope: mandate.scope,
      proposed_action: mandate.proposed_action,
      action_hash: mandate.action_hash,
      policy_version: mandate.policy_version,
      model_version: mandate.model_version,
      requires_confirmation: mandate.requires_confirmation,
    },
  });

  return mandate;
}

export function approveMandate(state: MerchantState, mandateId: string): Mandate {
  const mandate = state.mandates.find((m) => m.mandate_id === mandateId);
  if (!mandate) throw new Error("Mandate not found");
  if (mandate.policy_result === "BLOCK") {
    throw new Error(`Cannot approve blocked mandate: ${mandate.reason}`);
  }
  if (new Date(mandate.expires_at).getTime() < Date.now()) {
    throw new Error("Mandate expired");
  }
  if (mandate.user_approval_status === "rejected") {
    throw new Error("Mandate already rejected");
  }
  if (mandate.user_approval_status !== "pending") {
    throw new Error("Mandate is not pending approval");
  }

  mandate.user_approval_status = "approved";

  appendAudit(state, {
    agent_id: "consent_layer",
    agent_version: "1.0.0",
    event_type: "mandate.approved",
    reason: "Explicit user approval recorded",
    policy_checked: true,
    policy_result: mandate.policy_result,
    mandate_id: mandate.mandate_id,
  });

  return mandate;
}

export function rejectMandate(state: MerchantState, mandateId: string): Mandate {
  const mandate = state.mandates.find((m) => m.mandate_id === mandateId);
  if (!mandate) throw new Error("Mandate not found");
  if (mandate.executed) {
    throw new Error("Executed mandate is terminal");
  }
  if (mandate.user_approval_status === "rejected") {
    throw new Error("Mandate already rejected");
  }
  if (mandate.user_approval_status !== "pending") {
    throw new Error("Only pending mandates can be rejected");
  }
  if (new Date(mandate.expires_at).getTime() < Date.now()) {
    throw new Error("Mandate expired");
  }

  mandate.user_approval_status = "rejected";

  appendAudit(state, {
    agent_id: "consent_layer",
    agent_version: "1.0.0",
    event_type: "mandate.rejected",
    reason: "User rejected proposed action",
    policy_checked: true,
    policy_result: "BLOCK",
    mandate_id: mandate.mandate_id,
  });

  return mandate;
}

export function assertMandateExecutable(
  mandate: Mandate,
  state?: MerchantState
): void {
  if (mandate.policy_result === "BLOCK") {
    throw new Error(`Policy blocked: ${mandate.reason}`);
  }
  if (mandate.user_approval_status === "rejected") {
    throw new Error("Rejected mandate is terminal");
  }
  if (new Date(mandate.expires_at).getTime() < Date.now()) {
    throw new Error("Mandate expired");
  }
  if (mandate.requires_confirmation && mandate.user_approval_status !== "approved") {
    throw new Error(
      "User confirmation required — call POST /api/mandates/{id}/approve first"
    );
  }
  if (mandate.executed) {
    throw new Error("Mandate already executed");
  }
  if (
    state &&
    mandate.policy_snapshot_hash &&
    policySnapshotHash(state.policy) !== mandate.policy_snapshot_hash
  ) {
    throw new Error("Mandate policy snapshot is stale");
  }
}

export function assertMandateMatches(
  mandate: Mandate,
  scope: MandateScope,
  proposedAction: ProposedAction
): void {
  const expected = actionHash(scope, proposedAction, mandate.policy_version);
  if (
    mandate.scope !== scope ||
    mandate.action_hash !== expected ||
    JSON.stringify(mandate.proposed_action) !== JSON.stringify(proposedAction)
  ) {
    throw new Error("Mandate does not authorize this exact transaction");
  }
}

export function markMandateExecuted(state: MerchantState, mandateId: string): void {
  const mandate = state.mandates.find((m) => m.mandate_id === mandateId);
  if (!mandate || mandate.executed) return;
  if (mandate.user_approval_status === "rejected") {
    throw new Error("Rejected mandate cannot execute");
  }
  mandate.executed = true;
  appendAudit(state, {
    agent_id: "governance_kernel",
    agent_version: "1.0.0",
    event_type: "mandate.executed",
    reason: "Exact scoped mandate consumed by one transaction",
    policy_checked: true,
    policy_result: mandate.policy_result,
    mandate_id: mandate.mandate_id,
    model_version: mandate.model_version,
    meta: {
      action_hash: mandate.action_hash,
      policy_version: mandate.policy_version,
    },
  });
}

export function proposeDiscountMandate(
  state: MerchantState,
  params: {
    agent_id: string;
    amount: number;
    product_id?: string;
    order_id?: string;
    model_version?: string;
  }
) {
  return createMandate(state, {
    agent_id: params.agent_id,
    scope: "discount",
    proposed_action: {
      type: "discount",
      amount: params.amount,
      currency: "INR",
      product_id: params.product_id,
      order_id: params.order_id,
    },
      model_version: params.model_version,
  });
}

export { actionToScope };

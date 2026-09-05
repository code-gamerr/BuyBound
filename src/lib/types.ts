import type { UcpCart } from "./ucp/types";

export type LossReason =
  | "product_not_eligible"
  | "price_uncompetitive"
  | "missing_attributes"
  | "inventory_unavailable"
  | "delivery_too_slow"
  | "delivery_info_missing"
  | "policy_ambiguity"
  | "weak_recommendation"
  | "upsell_missed"
  | "checkout_failure"
  | "none";

export type LossCategory =
  | "PRICE"
  | "INVENTORY"
  | "DELIVERY"
  | "PRODUCT_ATTRIBUTE"
  | "RELEVANCE"
  | "POLICY"
  | "CHECKOUT"
  | "PAYMENT";

export type AllowedAction =
  | "offer_discount"
  | "add_bundle"
  | "fix_attributes"
  | "prefer_variant"
  | "retry_payment"
  | "create_order";

export interface MerchantPolicy {
  max_discount: number;
  max_order_value: number;
  max_campaign_budget: number;
  requires_user_confirmation: boolean;
  allowed_actions: AllowedAction[];
  approval_required_above: number;
  max_payment_retries: number;
  version?: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  brand: string;
  color: string;
  size?: string;
  price: number;
  competitor_price?: number;
  inventory: number;
  delivery_days: number | null;
  attributes: Record<string, string | number | boolean>;
  tags: string[];
  ai_score: number;
  image_hint: string;
  search_text?: string;
  updated_at?: string;
}

export interface Bundle {
  id: string;
  name: string;
  product_ids: string[];
  discount: number;
  active: boolean;
}

export interface Offer {
  id: string;
  product_id: string;
  discount: number;
  reason: string;
  created_by: string;
  active: boolean;
  expires_at: string;
  target_customer_id?: string;
}

export interface CustomerProfile {
  customer_id: string;
  recency_days: number;
  frequency: number;
  monetary_total: number;
  avg_order_value: number;
  tenure_days: number;
  distinct_products: number;
  country: string;
}

export interface BuyerIntent {
  id: string;
  query: string;
  category?: string;
  color?: string;
  size?: string;
  max_price?: number;
  max_delivery_days?: number;
  delivery_city?: string;
  delivery_deadline?: string;
  use_case?: string;
  gift?: boolean;
}

export interface EvaluationResult {
  intent_id: string;
  query: string;
  matched: boolean;
  recommended_product_id: string | null;
  conversion_probability: number;
  would_purchase: boolean;
  loss_reason: LossReason;
  loss_category: LossCategory;
  checks: {
    product: boolean;
    price: boolean;
    size: boolean;
    inventory: boolean;
    delivery: boolean;
    attributes: boolean;
    checkout: boolean;
  };
  notes: string[];
  revenue_if_won: number;
}

export interface SimulationReport {
  id: string;
  run_at: string;
  label: "before" | "after" | "adhoc";
  experiment_run_id?: string;
  intent_ids?: string[];
  total_intents: number;
  matched: number;
  recommended: number;
  checkouts: number;
  successful: number;
  lost: number;
  win_rate: number;
  revenue: number;
  loss_breakdown: Record<string, number>;
  results: EvaluationResult[];
}

export interface OptimizationAction {
  id: string;
  agent: "pricing" | "offer" | "upsell" | "catalog";
  action: AllowedAction;
  product_id?: string;
  proposed_discount?: number;
  bundle_ids?: string[];
  attribute_fixes?: Record<string, string | number | boolean>;
  prefer_product_id?: string;
  reason: string;
  expected_conversion_lift: number;
  expected_revenue_lift: number;
  target_customer_id?: string;
  policy_result: "APPROVED" | "BLOCKED" | "NEEDS_APPROVAL";
  policy_reason: string;
  executed: boolean;
  mandate_id?: string;
  retry_mandate_id?: string;
  model_version?: string;
  experiment_run_id?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  merchant_id: string;
  agent_id: string;
  agent_version: string;
  event_type: string;
  buyer_intent?: string;
  product_selected?: string;
  reason?: string;
  policy_checked?: boolean;
  policy_result?: string;
  discount?: number;
  order_id?: string;
  customer_id?: string;
  payment_attempt_id?: string;
  payment_id?: string;
  payment_status?: string;
  failure_reason?: string;
  retry_action?: string;
  final_result?: string;
  mandate_id?: string;
  session_id?: string;
  intent_id?: string;
  failure_code?: string;
  result?: string;
  model_version?: string;
  event_hash?: string;
  prev_hash?: string;
  meta?: Record<string, unknown>;
}

export type MandateScope = "discount" | "order" | "payment_retry" | "bundle";

export type ProposedAction =
  | {
      type: "discount";
      amount: number;
      currency: "INR";
      product_id?: string;
      order_id?: string;
    }
  | {
      type: "order";
      order_total: number;
      currency: "INR";
      product_id: string;
      order_id: string;
    }
  | { type: "payment_retry"; order_id: string }
  | { type: "bundle"; bundle_id: string; discount: number; currency: "INR" };

export interface Mandate {
  mandate_id: string;
  agent_id: string;
  merchant_id: string;
  scope: MandateScope;
  proposed_action: ProposedAction;
  policy_result: "ALLOW" | "BLOCK" | "NEEDS_APPROVAL";
  reason: string;
  action_hash: string;
  policy_version: string;
  policy_snapshot?: MerchantPolicy;
  policy_snapshot_hash?: string;
  model_version?: string;
  requires_confirmation: boolean;
  user_approval_status: "pending" | "approved" | "rejected" | "not_applicable";
  created_at: string;
  expires_at: string;
  session_id?: string;
  intent_id?: string;
  executed: boolean;
}

export interface AgentCatalogProduct {
  id: string;
  title: string;
  description: string;
  category: string;
  brand: string;
  attributes: Record<string, string | number | boolean>;
  tags: string[];
  price: { amount: number; currency: "INR" };
  availability: { in_stock: boolean; quantity: number };
  delivery: { eta_days: number | null; serviceable: boolean };
  media: { image_url: string };
  eligibility: {
    enable_search: boolean;
    enable_checkout: boolean;
    max_agent_discount: number;
  };
  updated_at: string;
}

export interface OrderRecord {
  id: string;
  razorpay_order_id: string;
  product_id: string;
  amount: number;
  discount: number;
  currency: string;
  status:
    | "created"
    | "payment_pending"
    | "attempted"
    | "paid"
    | "failed"
    | "retrying"
    | "aborted"
    | "abandoned"
    | "terminal";
  payment_id?: string;
  retries: number;
  buyer_intent: string;
  offer_id?: string;
  upsell_product_id?: string;
  order_items?: Array<{
    product_id: string;
    quantity: number;
    unit_price: number;
  }>;
  cart_id?: string;
  mandate_id?: string;
  retry_mandate_id?: string;
  payment_attempt_id?: string;
  idempotency_key?: string;
  idempotency_fingerprint?: string;
  audit_trail_ids: string[];
  created_at: string;
  force_fail?: boolean;
  failure_class?: string;
  failure_code?: string;
  inventory_adjusted?: boolean;
  updated_at?: string;
}

export interface PaymentAttempt {
  payment_attempt_id: string;
  order_id: string;
  idempotency_key?: string;
  provider_payment_id?: string;
  status: "pending" | "succeeded" | "failed";
  failure_code?: string;
  created_at: string;
  completed_at?: string;
}

export interface PaymentWebhookPayload {
  event_id: string;
  razorpay_order_id: string;
  razorpay_payment_id?: string;
  status: "paid" | "failed";
  failure_reason?: string;
  amount_paise?: number;
  currency?: string;
}

export interface PendingWebhook extends PaymentWebhookPayload {
  received_at: string;
}

export interface MerchantState {
  merchant_id: string;
  name: string;
  category: string;
  ai_commerce_score: number;
  campaign_spend: number;
  policy: MerchantPolicy;
  products: Product[];
  bundles: Bundle[];
  offers: Offer[];
  simulations: SimulationReport[];
  optimizations: OptimizationAction[];
  orders: OrderRecord[];
  mandates: Mandate[];
  experiment_run_id?: string;
  experiment_intents?: BuyerIntent[];
  processed_webhook_events?: string[];
  payment_attempts?: PaymentAttempt[];
  pending_webhooks?: PendingWebhook[];
  ucp_carts?: UcpCart[];
  customers?: CustomerProfile[];
  catalog_updated_at?: string;
  audit: AuditEvent[];
  catalog_fixed: boolean;
  demo_phase: "idle" | "before" | "diagnosed" | "optimized" | "transacted" | "after";
}

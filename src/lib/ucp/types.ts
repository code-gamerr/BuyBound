/** UCP-inspired subset types — hackathon façade, not full spec compliance. */

export type UcpCapability =
  | "discovery"
  | "product_feed"
  | "cart"
  | "checkout"
  | "payment"
  | "order_status";

export interface UcpDiscovery {
  protocol: "ucp-subset";
  version: "0.1.0";
  merchant_id: string;
  merchant_name: string;
  capabilities: UcpCapability[];
  payment_providers: Array<{ id: string; name: string; mode: "test" | "demo" }>;
  policy_summary: {
    max_discount: number;
    max_order_value: number;
    requires_user_confirmation: boolean;
  };
  endpoints: Record<string, string>;
}

export interface UcpProduct {
  id: string;
  name: string;
  category: string;
  brand: string;
  description: string;
  price: { amount: number; currency: "INR" };
  attributes: Record<string, string | number | boolean>;
  availability: "in_stock" | "out_of_stock";
  inventory_count: number;
  delivery: { days: number | null; sla_label: string | null };
  tags: string[];
}

export interface UcpCartLine {
  product_id: string;
  quantity: number;
  unit_price: number;
}

export interface UcpCart {
  id: string;
  merchant_id: string;
  buyer_id: string;
  lines: UcpCartLine[];
  subtotal: number;
  currency: "INR";
  created_at: string;
  updated_at: string;
}

export interface UcpCheckoutSession {
  cart_id: string;
  checkout_id: string;
  status: "pending_payment" | "paid" | "failed" | "blocked";
  order_id?: string;
  amount: number;
  currency: "INR";
  policy_result: string;
  razorpay_order_id?: string;
}

export interface UcpOrder {
  id: string;
  status: string;
  product_id: string;
  amount: number;
  discount: number;
  currency: string;
  payment_id?: string;
  created_at: string;
}

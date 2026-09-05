import type { AgentCatalogProduct, MerchantState, Product } from "../types";
import type { UcpDiscovery, UcpProduct } from "./types";

export function toUcpProduct(product: Product): UcpProduct {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    description:
      product.search_text ??
      `${product.name} — ${product.color}${product.size ? `, size ${product.size}` : ""}. ${product.tags.join(", ")}.`,
    price: { amount: product.price, currency: "INR" },
    attributes: {
      ...product.attributes,
      color: product.color,
      ...(product.size ? { size: product.size } : {}),
    },
    availability: product.inventory > 0 ? "in_stock" : "out_of_stock",
    inventory_count: product.inventory,
    delivery: {
      days: product.delivery_days,
      sla_label:
        product.delivery_days === 1
          ? "tomorrow"
          : product.delivery_days !== null
            ? `${product.delivery_days} days`
            : null,
    },
    tags: product.tags,
  };
}

export function toUcpAgentProduct(product: AgentCatalogProduct): UcpProduct {
  return {
    id: product.id,
    name: product.title,
    category: product.category,
    brand: product.brand,
    description: product.description,
    price: product.price,
    attributes: product.attributes,
    availability: product.availability.in_stock ? "in_stock" : "out_of_stock",
    inventory_count: product.availability.quantity,
    delivery: {
      days: product.delivery.eta_days,
      sla_label:
        product.delivery.eta_days === null
          ? null
          : product.delivery.eta_days === 1
            ? "tomorrow"
            : `${product.delivery.eta_days} days`,
    },
    tags: product.tags,
  };
}

export function buildDiscovery(
  state: MerchantState,
  baseUrl: string
): UcpDiscovery {
  const root = baseUrl.replace(/\/$/, "");
  return {
    protocol: "ucp-subset",
    version: "0.1.0",
    merchant_id: state.merchant_id,
    merchant_name: state.name,
    capabilities: [
      "discovery",
      "product_feed",
      "cart",
      "checkout",
      "payment",
      "order_status",
    ],
    payment_providers: [
      {
        id: "razorpay",
        name: "Razorpay",
        mode: process.env.RAZORPAY_KEY_ID ? "test" : "demo",
      },
    ],
    policy_summary: {
      max_discount: state.policy.max_discount,
      max_order_value: state.policy.max_order_value,
      requires_user_confirmation: state.policy.requires_user_confirmation,
    },
    endpoints: {
      discovery: `${root}/api/ucp/discovery`,
      products: `${root}/api/ucp/products`,
      cart: `${root}/api/ucp/cart`,
      checkout: `${root}/api/ucp/checkout`,
      orders: `${root}/api/ucp/orders`,
    },
  };
}

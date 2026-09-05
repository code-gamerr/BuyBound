const ML_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8001";

export type MlRankHit = {
  product_id: string;
  similarity: number;
  p_purchase?: number | null;
  combined_score?: number;
  product?: Record<string, unknown>;
};

export type MlRankResponse = {
  query: string;
  model: Record<string, unknown>;
  results: MlRankHit[];
};

export async function mlHealth(): Promise<{
  ok: boolean;
  model?: Record<string, unknown>;
  conversion_loaded?: boolean;
  reactivation_loaded?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(`${ML_URL}/health`, { cache: "no-store" });
    if (!res.ok) return { ok: false, error: `status ${res.status}` };
    const json = await res.json();
    return {
      ok: Boolean(json.ok),
      model: json.model,
      conversion_loaded: Boolean(json.conversion_loaded),
      reactivation_loaded: Boolean(json.reactivation_loaded),
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "ML service unreachable",
    };
  }
}

export async function mlRank(params: {
  query: string;
  top_k?: number;
  category?: string;
  color?: string;
  size?: string;
  max_price?: number;
  max_delivery_days?: number;
  discount?: number;
}): Promise<MlRankResponse | null> {
  try {
    const res = await fetch(`${ML_URL}/rank`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as MlRankResponse;
  } catch {
    return null;
  }
}

export async function mlPredict(features: {
  price?: number;
  discount?: number;
  category?: string;
  price_gap?: number;
  delivery_gap?: number;
  category_match?: number;
  attribute_match_score?: number;
  product_review_score?: number;
  buyer_category_affinity?: number;
  discount_applied?: number;
  delivery_days?: number | null;
  max_price?: number;
  max_delivery_days?: number;
}): Promise<{
  available: boolean;
  p_purchase: number | null;
  model_version?: string;
  top_contributing_features?: Array<{ feature: string; contribution: number }>;
  fallback?: string;
} | null> {
  try {
    const res = await fetch(`${ML_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(features),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function mlReload(): Promise<boolean> {
  try {
    const res = await fetch(`${ML_URL}/reload`, { method: "POST", cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function mlReactivate(features: {
  recency_days: number;
  frequency: number;
  monetary_total: number;
  avg_order_value: number;
  tenure_days: number;
  distinct_products: number;
  country: string;
}): Promise<{
  available: boolean;
  p_repeat_purchase: number | null;
  would_reactivate?: boolean;
  model_version?: string;
  top_contributing_features?: Array<{ feature: string; contribution: number }>;
  fallback?: string;
} | null> {
  try {
    const res = await fetch(`${ML_URL}/reactivation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(features),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function mlServiceUrl() {
  return ML_URL;
}

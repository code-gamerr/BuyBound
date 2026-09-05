/**
 * Offer agent elasticity — explicit rule-based function, NOT trained ML.
 * Formula shown on dashboard and in demo narration.
 *
 * conversion(discount_pct) = base_rate + (max_lift * discount_pct / saturation_point)
 */

export interface ElasticityParams {
  base_rate: number;
  max_lift: number;
  saturation_point: number;
  margin_pct: number;
}

export const DEFAULT_ELASTICITY: ElasticityParams = {
  base_rate: 0.041,
  max_lift: 0.032,
  saturation_point: 15,
  margin_pct: 0.28,
};

export function conversionFromDiscount(
  discountPct: number,
  params: ElasticityParams = DEFAULT_ELASTICITY
): number {
  const lift =
    params.max_lift * (Math.min(discountPct, params.saturation_point) / params.saturation_point);
  return Number((params.base_rate + lift).toFixed(4));
}

export function expectedProfitPerOrder(
  price: number,
  discount: number,
  params: ElasticityParams = DEFAULT_ELASTICITY
): {
  conversion: number;
  margin: number;
  expected_profit: number;
  formula: string;
} {
  const discountPct = price > 0 ? (discount / price) * 100 : 0;
  const conversion = conversionFromDiscount(discountPct, params);
  const netPrice = Math.max(0, price - discount);
  const margin = netPrice * params.margin_pct;
  const expected_profit = Number((conversion * margin).toFixed(2));
  return {
    conversion,
    margin: Number(margin.toFixed(2)),
    expected_profit,
    formula: `expected_profit = conversion(${conversion}) × margin(₹${margin.toFixed(0)})`,
  };
}

export function bestDiscountCandidate(
  price: number,
  candidates: number[],
  maxDiscount: number,
  params: ElasticityParams = DEFAULT_ELASTICITY
) {
  const allowed = candidates.filter((d) => d <= maxDiscount);
  let best = { discount: 0, expected_profit: 0, conversion: params.base_rate, formula: "" };
  for (const discount of allowed) {
    const ev = expectedProfitPerOrder(price, discount, params);
    if (ev.expected_profit > best.expected_profit) {
      best = { discount, ...ev };
    }
  }
  return best;
}

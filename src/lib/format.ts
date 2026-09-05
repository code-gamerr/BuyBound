export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Compact INR for report headlines (₹1.5L, ₹82K). */
export function formatInrCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 100000) {
    const lakhs = abs / 100000;
    const value = lakhs >= 10 ? lakhs.toFixed(0) : lakhs.toFixed(1);
    return `${sign}₹${value}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${Math.round(abs / 1000)}K`;
  }
  return formatInr(amount);
}

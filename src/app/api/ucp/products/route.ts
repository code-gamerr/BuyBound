import { NextResponse } from "next/server";
import { getAgentCatalogProducts } from "@/lib/agent-catalog";
import { loadState } from "@/lib/store";
import { toUcpAgentProduct } from "@/lib/ucp/mappers";

export async function GET(req: Request) {
  const state = await loadState();
  const url = new URL(req.url);
  const category = url.searchParams.get("category") ?? undefined;
  const inStock = url.searchParams.get("in_stock") === "true";

  let products = getAgentCatalogProducts(state);
  if (category) products = products.filter((p) => p.category === category);
  if (inStock) products = products.filter((p) => p.availability.in_stock);

  return NextResponse.json({
    count: products.length,
    products: products.map(toUcpAgentProduct),
  });
}

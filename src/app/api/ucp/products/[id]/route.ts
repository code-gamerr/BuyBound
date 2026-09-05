import { NextResponse } from "next/server";
import { getAgentCatalogProduct } from "@/lib/agent-catalog";
import { loadState } from "@/lib/store";
import { toUcpAgentProduct } from "@/lib/ucp/mappers";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  try {
    const state = await loadState();
    const product = getAgentCatalogProduct(state, id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({ product: toUcpAgentProduct(product) });
  } catch {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
}

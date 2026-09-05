import { NextResponse } from "next/server";
import { getAgentCatalogProduct } from "@/lib/agent-catalog";
import { loadState } from "@/lib/store";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ product_id: string }> }
) {
  const { product_id } = await ctx.params;
  try {
    const state = await loadState();
    const product = getAgentCatalogProduct(state, product_id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json(product, {
      headers: {
        "Cache-Control": "public, max-age=60",
        "Content-Type": "application/json",
      },
    });
  } catch {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
}

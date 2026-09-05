import { NextResponse } from "next/server";
import { getAgentCatalogProducts } from "@/lib/agent-catalog";
import { loadState } from "@/lib/store";

const MAX_LIMIT = 500;

/** Read-only agent catalog feed — for our simulator and demo only. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const rawLimit = url.searchParams.get("limit");
  const rawOffset = url.searchParams.get("offset");
  const rawUpdatedSince = url.searchParams.get("updated_since");
  const category = url.searchParams.get("category");
  const limit = rawLimit === null ? 100 : Number(rawLimit);
  const offset = rawOffset === null ? 0 : Number(rawOffset);
  if (
    !Number.isInteger(limit) ||
    limit <= 0 ||
    limit > MAX_LIMIT ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    return NextResponse.json(
      {
        error: `limit must be an integer from 1 to ${MAX_LIMIT} and offset a non-negative integer`,
      },
      { status: 400 }
    );
  }
  const updatedSince = rawUpdatedSince ? new Date(rawUpdatedSince) : null;
  if (updatedSince && Number.isNaN(updatedSince.getTime())) {
    return NextResponse.json({ error: "updated_since must be an ISO date" }, { status: 400 });
  }

  const state = await loadState();
  const allProducts = getAgentCatalogProducts(state).filter(
    (product) => !category || product.category === category
  );
  const filtered = updatedSince
    ? allProducts.filter(
        (product) => new Date(product.updated_at).getTime() > updatedSince.getTime()
      )
    : allProducts;
  const products = filtered.slice(offset, offset + limit);
  return NextResponse.json(
    {
      merchant_id: state.merchant_id,
      count: filtered.length,
      returned_count: products.length,
      offset,
      limit,
      products,
      _note: "Simulated feed for buyer simulator — not pushed to external platforms.",
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60",
        "Content-Type": "application/json",
      },
    }
  );
}

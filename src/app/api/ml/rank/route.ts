import { NextResponse } from "next/server";
import { mlHealth, mlRank, mlReload, mlServiceUrl } from "@/lib/ml/client";
import { requireApiKey } from "@/lib/auth";
import { intentInputSchema } from "@/lib/schemas";

export async function GET() {
  const health = await mlHealth();
  return NextResponse.json({
    service_url: mlServiceUrl(),
    ...health,
  });
}

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "A JSON object is required" }, { status: 400 });
  }
  if (body.action === "reload") {
    const ok = await mlReload();
    const health = await mlHealth();
    return NextResponse.json({ reloaded: ok, ...health });
  }
  const parsed = intentInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid intent input" }, { status: 400 });
  }
  const topK = body.top_k === undefined ? 8 : Number(body.top_k);
  if (!Number.isInteger(topK) || topK < 1 || topK > 50) {
    return NextResponse.json({ error: "top_k must be an integer from 1 to 50" }, { status: 400 });
  }
  const ranked = await mlRank({
    ...parsed.data,
    top_k: topK,
    discount: body.discount,
  });
  if (!ranked) {
    return NextResponse.json(
      {
        error: "ML service unavailable. Start with: npm run ml:serve",
        service_url: mlServiceUrl(),
      },
      { status: 503 }
    );
  }
  return NextResponse.json(ranked);
}

import { NextResponse } from "next/server";
import { runGrowthOptimizations } from "@/lib/agents/growth";
import { updateState } from "@/lib/store";
import { requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const body = await req.json().catch(() => ({}));
  const include_policy_demo = body.include_policy_demo === true;

  const state = await updateState(async (s) => {
    const report =
      s.simulations.find((x) => x.label === "before") ?? s.simulations[0];
    if (!report) throw new Error("Run simulation before optimizing");
    await runGrowthOptimizations(s, report, {
      include_policy_demo,
      experiment_run_id: s.experiment_run_id,
    });
    return s;
  });

  return NextResponse.json({
    optimizations: state.optimizations.slice(0, 20),
    offers: state.offers,
    bundles: state.bundles,
    ai_commerce_score: state.ai_commerce_score,
    demo_phase: state.demo_phase,
  });
}

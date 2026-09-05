import { NextResponse } from "next/server";
import { runDemoPipeline } from "@/lib/demo-pipeline";
import { diagnoseSimulation } from "@/lib/diagnoser";
import { buildGrowthReport } from "@/lib/growth-report";
import { computeKpis } from "@/lib/metrics";
import { compareSimulations } from "@/lib/simulator";
import { requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const body = await req.json().catch(() => ({}));
  const requestedCount = Number(body.count ?? 100);
  if (!Number.isInteger(requestedCount) || requestedCount < 50) {
    return NextResponse.json(
      { error: "count must be an integer greater than or equal to 50" },
      { status: 400 }
    );
  }
  const count = Math.min(2000, requestedCount);
  const phase = (body.phase ?? "full") as "full" | "before" | "optimize" | "after";
  const run_id = body.run_id as string | undefined;

  try {
    const state = await runDemoPipeline({ intent_count: count, phase, run_id });
    const before = state.simulations.find((s) => s.label === "before");
    const after = state.simulations.find((s) => s.label === "after");
    const diagnosis = before ? diagnoseSimulation(state, before) : null;
    const comparison =
      before && after ? compareSimulations(before, after) : null;
    const growth_report = buildGrowthReport(state);

    return NextResponse.json({
      ok: true,
      experiment_run_id: state.experiment_run_id,
      demo_phase: state.demo_phase,
      growth_report,
      kpis: computeKpis(state),
      diagnosis,
      comparison,
      optimizations: state.optimizations.slice(0, 15),
      policy_moments: state.optimizations.filter(
        (o) =>
          o.agent === "offer" &&
          o.proposed_discount &&
          o.proposed_discount >= 350
      ),
      audit_tail: state.audit.slice(0, 200),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Demo failed" },
      { status: 500 }
    );
  }
}

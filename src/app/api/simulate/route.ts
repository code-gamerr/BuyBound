import { NextResponse } from "next/server";
import { generateSyntheticIntents } from "@/lib/seed";
import { runSimulationWithMl } from "@/lib/simulator";
import { updateState } from "@/lib/store";
import { appendAudit } from "@/lib/audit";
import { diagnoseSimulation } from "@/lib/diagnoser";
import { mlHealth } from "@/lib/ml/client";
import { requireApiKey } from "@/lib/auth";

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;
  const body = await req.json().catch(() => ({}));
  const requestedCount = Number(body.count ?? 1000);
  if (!Number.isInteger(requestedCount) || requestedCount < 10) {
    return NextResponse.json(
      { error: "count must be an integer greater than or equal to 10" },
      { status: 400 }
    );
  }
  const count = Math.min(2000, requestedCount);
  const label = (body.label ?? "adhoc") as "before" | "after" | "adhoc";
  const seed = Number(body.seed ?? 42);
  if (!Number.isInteger(seed)) {
    return NextResponse.json(
      { error: "seed must be an integer" },
      { status: 400 }
    );
  }
  const deterministic = body.deterministic === true;
  const health = await mlHealth();

  const state = await updateState(async (s) => {
    const intents = generateSyntheticIntents(count, seed);
    const report = await runSimulationWithMl(s, intents, label, {
      deterministic,
      seed,
    });
    s.simulations = s.simulations.filter((x) => x.label !== label);
    s.simulations.unshift(report);
    if (label === "before") s.demo_phase = "before";
    if (label === "after") s.demo_phase = "after";
    s.ai_commerce_score = diagnoseSimulation(s, report).ai_commerce_score;
    appendAudit(s, {
      agent_id: "buyer_simulator",
      agent_version: "1.0.0",
      event_type: `simulation.${label}`,
      reason: `Simulated ${count} AI buyer intents (pretrained=${health.ok})`,
      final_result: `win_rate=${report.win_rate}%`,
      meta: {
        simulation_id: report.id,
        seed,
        ml_ok: health.ok,
        ml_model: health.model,
      },
    });
    return s;
  });

  const report = state.simulations[0];
  const diagnosis = diagnoseSimulation(state, report);

  return NextResponse.json({
    report: {
      id: report.id,
      ...(deterministic ? report : {}),
      label: report.label,
      total_intents: report.total_intents,
      successful: report.successful,
      lost: report.lost,
      win_rate: report.win_rate,
      revenue: report.revenue,
      loss_breakdown: report.loss_breakdown,
      sample_results: report.results.slice(0, 12),
    },
    diagnosis,
    ml: health,
  });
}

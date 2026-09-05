import { NextResponse } from "next/server";
import { diagnoseSimulation } from "@/lib/diagnoser";
import { loadState } from "@/lib/store";

export async function GET() {
  const state = await loadState();
  const report =
    state.simulations.find((s) => s.label === "before") ??
    state.simulations[0];

  if (!report) {
    return NextResponse.json(
      { error: "No simulation found. Run /api/simulate first." },
      { status: 400 }
    );
  }

  const diagnosis = diagnoseSimulation(state, report);
  const example = report.results.find((r) => !r.would_purchase) ?? report.results[0];

  return NextResponse.json({ diagnosis, example });
}

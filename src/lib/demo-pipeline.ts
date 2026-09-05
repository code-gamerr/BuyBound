import { randomUUID } from "crypto";
import { bootstrapMerchant } from "./bootstrap";
import { runGrowthOptimizations } from "./agents/growth";
import { diagnoseSimulation } from "./diagnoser";
import { generateSyntheticIntents } from "./seed";
import { runSimulationWithMl } from "./simulator";
import { acquireExperimentLock, updateState } from "./store";
import { appendAudit } from "./audit";
import { mlHealth } from "./ml/client";

let activeFullRun = false;

export async function runDemoPipeline(opts: {
  intent_count?: number;
  phase?: "full" | "before" | "optimize" | "after";
  run_id?: string;
} = {}) {
  const count = opts.intent_count ?? 100;
  const phase = opts.phase ?? "full";
  const health = await mlHealth();
  let releaseLock: (() => Promise<void>) | undefined;

  if (phase === "full") {
    if (activeFullRun) throw new Error("Another demo experiment is already running");
    activeFullRun = true;
    try {
      releaseLock = await acquireExperimentLock();
    } catch (error) {
      activeFullRun = false;
      throw error;
    }
  }

  try {
    return await updateState(async (state) => {
    if (phase === "full") {
      const fresh = await bootstrapMerchant();
      Object.assign(state, fresh);
      state.experiment_run_id = randomUUID();
      state.experiment_intents = generateSyntheticIntents(count, 42);
      // Deterministic baseline defect: delivery ETA is missing for runner SKUs.
      // The catalog agent repairs this in the treatment pass.
      for (const product of state.products) {
        if (product.category === "running_shoes") {
          product.delivery_days = null;
          delete product.attributes.delivery_sla;
        }
      }
    } else if (phase === "before") {
      state.experiment_run_id = randomUUID();
      state.experiment_intents = generateSyntheticIntents(count, 42);
      state.simulations = state.simulations.filter(
        (simulation) => !["before", "after"].includes(simulation.label)
      );
    } else if (
      !state.experiment_run_id ||
      !state.experiment_intents ||
      state.experiment_intents.length !== count ||
      (opts.run_id && opts.run_id !== state.experiment_run_id)
    ) {
      throw new Error("Active experiment run is missing or does not match");
    }

    const intents = state.experiment_intents;

    if (phase === "before" || phase === "full") {
      if (phase === "full") {
        state.offers = [];
        state.bundles = [];
        state.optimizations = [];
        state.campaign_spend = 0;
        state.catalog_fixed = false;
        state.ai_commerce_score = 48;
      }

      const before = await runSimulationWithMl(state, intents, "before");
      before.experiment_run_id = state.experiment_run_id;
      before.intent_ids = intents.map((intent) => intent.id);
      state.simulations = state.simulations.filter((s) => s.label !== "before");
      state.simulations.unshift(before);
      state.demo_phase = "before";
      state.ai_commerce_score = diagnoseSimulation(state, before).ai_commerce_score;

      appendAudit(state, {
        agent_id: "buyer_simulator",
        agent_version: "1.0.0",
        event_type: "simulation.before",
        reason: `Simulated ${count} AI buyer intents (pretrained=${health.ok})`,
        final_result: `win_rate=${before.win_rate}% revenue=₹${before.revenue}`,
        model_version:
          typeof health.model?.conversion_model_version === "string"
            ? health.model.conversion_model_version
            : undefined,
        meta: {
          simulation_id: before.id,
          run_id: state.experiment_run_id,
          seed: 42,
          intent_ids: intents.map((intent) => intent.id),
          ml_model: health.model ?? null,
          ml_ok: health.ok,
        },
      });
    }

    if (phase === "optimize" || phase === "full") {
      const before =
        state.simulations.find((s) => s.label === "before") ??
        (await runSimulationWithMl(state, intents, "before"));
      if (
        before.experiment_run_id &&
        before.experiment_run_id !== state.experiment_run_id
      ) {
        throw new Error("Baseline report belongs to a different experiment run");
      }
      if (!state.simulations.find((s) => s.label === "before")) {
        before.experiment_run_id = state.experiment_run_id;
        before.intent_ids = intents.map((intent) => intent.id);
        state.simulations.unshift(before);
      }

      const diagnosis = diagnoseSimulation(state, before);
      state.demo_phase = "diagnosed";
      appendAudit(state, {
        agent_id: "diagnoser",
        agent_version: "1.0.0",
        event_type: "diagnosis.complete",
        reason: diagnosis.headline,
        meta: { items: diagnosis.items.slice(0, 5) },
      });

      const actions = await runGrowthOptimizations(state, before, {
        include_policy_demo: true,
        experiment_run_id: state.experiment_run_id,
      });

      appendAudit(state, {
        agent_id: "growth_orchestrator",
        agent_version: "1.0.0",
        event_type: "optimization.batch_complete",
        reason: `Executed ${actions.filter((a) => a.executed).length} bounded optimizations`,
        policy_checked: true,
        policy_result: "APPROVED",
        meta: { action_ids: actions.map((a) => a.id) },
      });
    }

    if (phase === "after" || phase === "full") {
      const after = await runSimulationWithMl(state, intents, "after");
      after.experiment_run_id = state.experiment_run_id;
      after.intent_ids = intents.map((intent) => intent.id);
      const beforeIds = new Set(intents.map((intent) => intent.id));
      const afterIds = new Set(after.results.map((result) => result.intent_id));
      if (
        beforeIds.size !== afterIds.size ||
        [...beforeIds].some((id) => !afterIds.has(id))
      ) {
        throw new Error(
          "Experiment intent population changed between baseline and treatment"
        );
      }
      state.simulations = state.simulations.filter((s) => s.label !== "after");
      state.simulations.unshift(after);
      state.demo_phase = "after";
      state.ai_commerce_score = Math.max(
        state.ai_commerce_score,
        diagnoseSimulation(state, after).ai_commerce_score
      );

      appendAudit(state, {
        agent_id: "buyer_simulator",
        agent_version: "1.0.0",
        event_type: "simulation.after",
        reason: `Re-simulated ${count} AI buyer intents after optimization`,
        final_result: `win_rate=${after.win_rate}% revenue=₹${after.revenue}`,
        model_version:
          typeof health.model?.conversion_model_version === "string"
            ? health.model.conversion_model_version
            : undefined,
        meta: {
          simulation_id: after.id,
          run_id: state.experiment_run_id,
          seed: 42,
          intent_ids: intents.map((intent) => intent.id),
          ml_ok: health.ok,
        },
      });
    }

    return state;
    });
  } finally {
    if (phase === "full") activeFullRun = false;
    if (releaseLock) await releaseLock();
  }
}

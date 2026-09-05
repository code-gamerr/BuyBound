import { promises as fs } from "fs";
import { randomUUID } from "crypto";
import path from "path";
import { bootstrapMerchant } from "./bootstrap";
import type { MerchantState } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const STATE_FILE = path.join(DATA_DIR, "merchant-state.json");
const EXPERIMENT_LOCK_FILE = path.join(DATA_DIR, "demo-experiment.lock");
const STATE_LOCK_FILE = path.join(DATA_DIR, "merchant-state.lock");
let mutationQueue: Promise<unknown> = Promise.resolve();

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function loadState(): Promise<MerchantState> {
  await ensureDir();
  try {
    const raw = await fs.readFile(STATE_FILE, "utf8");
    const state = JSON.parse(raw) as MerchantState;
    if (!state.mandates) state.mandates = [];
    if (!state.experiment_intents) state.experiment_intents = [];
    if (!state.processed_webhook_events) state.processed_webhook_events = [];
    if (!state.payment_attempts) state.payment_attempts = [];
    if (!state.pending_webhooks) state.pending_webhooks = [];
    if (!state.ucp_carts) state.ucp_carts = [];
    if (!state.policy) {
      state.policy = {
        max_discount: 0,
        max_order_value: 0,
        max_campaign_budget: 0,
        requires_user_confirmation: true,
        allowed_actions: [],
        approval_required_above: 0,
        max_payment_retries: 0,
        version: "missing-policy",
      };
    } else if (!state.policy.version) {
      state.policy.version = "policy-v1";
    }
    return state;
  } catch (error) {
    if (
      !error ||
      typeof error !== "object" ||
      !("code" in error) ||
      error.code !== "ENOENT"
    ) {
      throw error;
    }
    const seed = await bootstrapMerchant();
    await saveState(seed);
    return seed;
  }
}

export async function saveState(state: MerchantState): Promise<void> {
  await ensureDir();
  const tempFile = `${STATE_FILE}.${process.pid}.${randomUUID()}.tmp`;
  const handle = await fs.open(tempFile, "w");
  try {
    await handle.writeFile(JSON.stringify(state, null, 2), "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await fs.rename(tempFile, STATE_FILE);
      return;
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error.code === "EPERM" || error.code === "EBUSY") &&
        attempt < 4
      ) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        continue;
      }
      throw error;
    }
  }
}

export async function resetState(): Promise<MerchantState> {
  return enqueue(async () => {
    const seed = await bootstrapMerchant();
    await saveState(seed);
    return seed;
  });
}

export async function acquireExperimentLock(): Promise<() => Promise<void>> {
  await ensureDir();
  try {
    const handle = await fs.open(EXPERIMENT_LOCK_FILE, "wx");
    await handle.writeFile(
      JSON.stringify({ pid: process.pid, created_at: new Date().toISOString() }),
      "utf8"
    );
    await handle.close();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "EEXIST"
    ) {
      const stat = await fs.stat(EXPERIMENT_LOCK_FILE).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > 30 * 60 * 1000) {
        await fs.unlink(EXPERIMENT_LOCK_FILE).catch(() => undefined);
        return acquireExperimentLock();
      }
      throw new Error("Another demo experiment is already running");
    }
    throw error;
  }
  return async () => {
    await fs.unlink(EXPERIMENT_LOCK_FILE).catch(() => undefined);
  };
}

export async function updateState(
  updater: (state: MerchantState) => MerchantState | Promise<MerchantState>
): Promise<MerchantState> {
  return enqueue(async () => {
    const current = await loadState();
    const next = await updater(current);
    await saveState(next);
    return next;
  });
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const run = mutationQueue.then(
    async () => {
      const release = await acquireStateLock();
      try {
        return await operation();
      } finally {
        await release();
      }
    },
    async () => {
      const release = await acquireStateLock();
      try {
        return await operation();
      } finally {
        await release();
      }
    }
  );
  mutationQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function acquireStateLock(): Promise<() => Promise<void>> {
  await ensureDir();
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const handle = await fs.open(STATE_LOCK_FILE, "wx");
      await handle.writeFile(
        JSON.stringify({ pid: process.pid, created_at: new Date().toISOString() }),
        "utf8"
      );
      await handle.close();
      return async () => {
        await fs.unlink(STATE_LOCK_FILE).catch(() => undefined);
      };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "EEXIST"
      ) {
        const stat = await fs.stat(STATE_LOCK_FILE).catch(() => null);
        if (stat && Date.now() - stat.mtimeMs > 30_000) {
          await fs.unlink(STATE_LOCK_FILE).catch(() => undefined);
          continue;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
        continue;
      }
      throw error;
    }
  }
  throw new Error("Merchant state is busy; retry the request");
}

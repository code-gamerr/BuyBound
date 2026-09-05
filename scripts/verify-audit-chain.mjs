#!/usr/bin/env node
/**
 * Verify tamper-evident audit hash chain.
 * Usage: node scripts/verify-audit-chain.mjs
 */
import { createHash } from "crypto";
import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const GENESIS = "0".repeat(64);
const STATE = path.join(process.cwd(), "data", "merchant-state.json");

function sha256(s) {
  return createHash("sha256").update(s).digest("hex");
}

function canonical(event, meta) {
  const rest = { ...event };
  delete rest.event_hash;
  return JSON.stringify({
    id: meta.id,
    timestamp: meta.timestamp,
    merchant_id: meta.merchant_id,
    prev_hash: meta.prev_hash,
    ...rest,
  });
}

export function verifyEvents(events) {
  if (events.length === 0) return true;
  const chronological = [...events].reverse();
  let expectedPrev = GENESIS;

  for (const event of chronological) {
    if (event.prev_hash !== expectedPrev) {
      return false;
    }
    const { id, timestamp, merchant_id, prev_hash, ...partial } = event;
    const payload = canonical(partial, { id, timestamp, merchant_id, prev_hash });
    const recomputed = sha256(payload);
    if (recomputed !== event.event_hash) {
      return false;
    }
    expectedPrev = event.event_hash;
  }
  return true;
}

async function main() {
  const raw = await readFile(STATE, "utf8");
  const state = JSON.parse(raw);
  const events = state.audit ?? [];

  if (events.length === 0) {
    console.log("No audit events.");
    process.exit(0);
  }

  if (verifyEvents(events)) {
    console.log(`OK — verified ${events.length} audit events`);
    process.exit(0);
  }
  console.error("FAIL — audit chain is invalid");
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

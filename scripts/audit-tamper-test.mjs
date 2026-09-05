#!/usr/bin/env node
import { readFile } from "fs/promises";
import path from "path";
import { verifyEvents } from "./verify-audit-chain.mjs";

const statePath = path.join(process.cwd(), "data", "merchant-state.json");
const state = JSON.parse(await readFile(statePath, "utf8"));
const events = state.audit ?? [];

if (!verifyEvents(events)) {
  throw new Error("Fixture audit chain is already invalid");
}
if (events.length === 0) {
  throw new Error("No audit events available for tamper test");
}

const tampered = structuredClone(events);
tampered[Math.floor(tampered.length / 2)].reason = "tampered";
if (verifyEvents(tampered)) {
  throw new Error("Audit verifier accepted a tampered event");
}

console.log(`OK — tamper detection caught a modified event in ${events.length} events`);

#!/usr/bin/env node
/**
 * Offline validation run. Requires the Next.js app to be running.
 * The report is deterministic for a given seed; timing is recorded separately.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";

const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const apiKey = process.env.AGENT_API_KEY || "demo-agent-key";
const headers = {
  "Content-Type": "application/json",
  "x-api-key": apiKey,
};
const seed = 42;
const count = 1000;
const artifactDir = new URL("../artifacts/validation/", import.meta.url);

async function requestReport() {
  const response = await fetch(`${base}/api/simulate`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      count,
      label: "adhoc",
      seed,
      deterministic: true,
    }),
  });
  const payload = await response.json();
  if (!response.ok || !payload.report?.results) {
    throw new Error(`Validation request failed: ${JSON.stringify(payload)}`);
  }
  return payload.report;
}

function reportHash(report) {
  return createHash("sha256")
    .update(JSON.stringify(report))
    .digest("hex");
}

async function main() {
  const started = performance.now();
  const report = await requestReport();
  const elapsedMs = Math.round((performance.now() - started) * 100) / 100;
  const firstHash = reportHash(report);

  const repeat = await requestReport();
  const repeatHash = reportHash(repeat);
  if (firstHash !== repeatHash || JSON.stringify(report) !== JSON.stringify(repeat)) {
    throw new Error("Deterministic validation report changed on repeat run");
  }

  await mkdir(artifactDir, { recursive: true });
  await writeFile(
    new URL("1000-intent-report.json", artifactDir),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8"
  );
  await writeFile(
    new URL("1000-intent-timing.json", artifactDir),
    `${JSON.stringify(
      {
        count,
        seed,
        elapsed_ms: elapsedMs,
        report_sha256: firstHash,
        reproducible: true,
        measured_at: new Date().toISOString(),
      },
      null,
      2
    )}\n`,
    "utf8"
  );

  console.log(
    JSON.stringify(
      {
        count,
        seed,
        elapsed_ms: elapsedMs,
        report_sha256: firstHash,
        reproducible: true,
        win_rate: report.win_rate,
        revenue: report.revenue,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

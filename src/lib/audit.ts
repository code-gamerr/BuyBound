import { createHash, randomUUID } from "crypto";
import type { AuditEvent, MerchantState } from "./types";

const GENESIS_HASH = "0".repeat(64);

function canonicalPayload(
  partial: Omit<AuditEvent, "id" | "timestamp" | "merchant_id" | "event_hash" | "prev_hash">,
  meta: { id: string; timestamp: string; merchant_id: string; prev_hash: string }
): string {
  return JSON.stringify({
    id: meta.id,
    timestamp: meta.timestamp,
    merchant_id: meta.merchant_id,
    prev_hash: meta.prev_hash,
    ...partial,
  });
}

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Append-only audit with tamper-evident hash chain. */
export function appendAudit(
  state: MerchantState,
  partial: Omit<
    AuditEvent,
    "id" | "timestamp" | "merchant_id" | "event_hash" | "prev_hash"
  >
): AuditEvent {
  const prev_hash =
    state.audit.length > 0 ? (state.audit[0].event_hash ?? GENESIS_HASH) : GENESIS_HASH;

  const id = randomUUID();
  const timestamp = new Date().toISOString();
  const event_hash = sha256(
    canonicalPayload(partial, {
      id,
      timestamp,
      merchant_id: state.merchant_id,
      prev_hash,
    })
  );

  const event: AuditEvent = {
    id,
    timestamp,
    merchant_id: state.merchant_id,
    prev_hash,
    event_hash,
    ...partial,
  };

  state.audit.unshift(event);
  return event;
}

export function verifyAuditChain(events: AuditEvent[]): {
  valid: boolean;
  checked: number;
  broken_at?: string;
  reason?: string;
} {
  if (events.length === 0) {
    return { valid: true, checked: 0 };
  }

  // Events stored newest-first; verify from oldest to newest.
  const chronological = [...events].reverse();
  let expectedPrev = GENESIS_HASH;

  for (const event of chronological) {
    if (event.prev_hash !== expectedPrev) {
      return {
        valid: false,
        checked: chronological.indexOf(event),
        broken_at: event.id,
        reason: `prev_hash mismatch at event ${event.id}`,
      };
    }

    const {
      id,
      timestamp,
      merchant_id,
      prev_hash,
      event_hash: storedHash,
      ...rest
    } = event;
    const recomputed = sha256(
      canonicalPayload(rest, {
        id,
        timestamp,
        merchant_id,
        prev_hash,
      })
    );

    if (recomputed !== storedHash) {
      return {
        valid: false,
        checked: chronological.indexOf(event),
        broken_at: event.id,
        reason: `event_hash mismatch at event ${event.id}`,
      };
    }

    expectedPrev = storedHash;
  }

  return { valid: true, checked: chronological.length };
}

export function auditCompleteness(state: MerchantState): number {
  const moneyEvents = state.audit.filter(
    (e) =>
      e.event_type.includes("payment") ||
      e.event_type.includes("order") ||
      e.event_type.includes("discount") ||
      e.event_type.includes("offer") ||
      e.event_type.includes("mandate")
  );
  if (moneyEvents.length === 0) return 0;
  const complete = moneyEvents.filter(
    (e) => e.policy_checked !== undefined && e.policy_result
  ).length;
  return Math.round((complete / moneyEvents.length) * 100);
}

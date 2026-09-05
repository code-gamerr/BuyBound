import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

const DEMO_API_KEY = "demo-agent-key";

function configuredApiKey(): string {
  if (process.env.AGENT_API_KEY) return process.env.AGENT_API_KEY;
  if (process.env.NODE_ENV === "production") return "";
  return DEMO_API_KEY;
}

export function authenticatedAgentId(req: Request): string {
  // Identity is derived from the configured credential, never from request headers.
  void req;
  return process.env.AGENT_ID || "demo-agent";
}

export function requireAgentIdentity(req: Request): NextResponse | null {
  const claimed = req.headers.get("x-agent-id");
  if (claimed && claimed !== authenticatedAgentId(req)) {
    return NextResponse.json(
      { error: "Agent identity does not match authenticated credentials" },
      { status: 403 }
    );
  }
  return null;
}

export function isAuthorized(req: Request): boolean {
  const expected = configuredApiKey();
  const provided = req.headers.get("x-api-key") ?? "";
  if (!expected || !provided) return false;
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  return (
    expectedBytes.length === providedBytes.length &&
    timingSafeEqual(expectedBytes, providedBytes)
  );
}

export function requireApiKey(req: Request): NextResponse | null {
  if (isAuthorized(req)) return null;
  return NextResponse.json(
    { error: "Authentication required" },
    { status: 401 }
  );
}

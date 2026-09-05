# CLAUDE.md

Instructions for Claude Code (and compatible agents) in this repository.

@AGENTS.md

---

## Role

You are helping build and refine **BuyBound** for the Razorpay AI Buildathon (Track 01). Prefer shipping a judge-ready demo over speculative features.

## Before changing code

1. Read `AGENTS.md` (authoritative project rules).
2. For behavior/product intent, skim `docs/PROBLEM_STATEMENT.md`.
3. For module/API placement, use `docs/ARCHITECTURE.md`.
4. For Next.js 16 APIs, check `node_modules/next/dist/docs/` — do not assume older Next.js habits.

## Preferred workflow

1. State the smallest change that preserves the Track 01 bar (gates, audit, failure recovery).
2. Implement in `src/lib/*` first; wire thin API routes; update UI last if needed.
3. Verify with `npm run build` and, when the server is up, `npm run demo:api` or a manual pass on `/demo`.
4. Keep docs in sync if you change the public loop, APIs, or demo scenes.

## Implementation notes for Claude

- Use the existing file-backed store (`src/lib/store.ts`). Do not introduce a database unless explicitly requested.
- When adding a money action: call `evaluatePolicy` / `applyPolicyToOptimization`, then `appendAudit`, then mutate state.
- Checkout failure demo depends on `force_fail` + `/api/checkout/retry`. Do not remove that path.
- Growth agent orchestration lives in `src/lib/agents/growth.ts` (imports are `../audit`, `../policy-engine`, etc.).
- Turbopack root is set in `next.config.ts` to this package directory — keep that if the parent folder is a larger git repo.

## Out of scope unless asked

- Track 02 fraud offense tooling
- Production merchant onboarding / real KYC
- Multi-tenant auth
- Rewriting the stack away from Next.js

## Response style in this repo

- Be direct and concise.
- Cite files with paths when pointing at code.
- Do not claim live production uplift; cite simulator/`/demo` results only.

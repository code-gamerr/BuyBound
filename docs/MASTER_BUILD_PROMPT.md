# Master Build Prompt: AI Commerce Growth Agent (Track 01)

> Paste this document to orient coding agents. Implementation mapping: [MASTER_BUILD.md](./MASTER_BUILD.md).

## North star

Run an AI-commerce experiment: identify lost opportunities → bounded agent actions → Razorpay → measured uplift — with **every money action explainable, bounded, and gated**.

**Governance kernel is the product.** Growth agents are demo clients.

## Build order (non-negotiable)

1. Deterministic commerce core
2. Policy / consent / audit kernel (mandates)
3. Razorpay + failure recovery
4. Agent-readable catalog feed
5. Rule-based buyer simulator
6. Transparent growth agents (elasticity, not black-box ML)
7. Before/after experiment engine
8. Dashboard UI

## Tier 0 acceptance

Happy path + induced failure path, both fully in audit log:

1. Offer proposed → policy ALLOW → user approves → payment succeeds
2. ₹800 discount BLOCKED → re-propose ₹500 → approve → payment fails → retry → success

## Key schemas

See master prompt sections 4–5 for mandates, audit_events hash chain, and policy config.

## Adapted stack in this repo

- **Runtime:** Next.js 16 + TypeScript (not FastAPI — same behavioral rules)
- **State:** `data/merchant-state.json` (not PostgreSQL — hackathon velocity)
- **ML:** Optional FastAPI ranker (`ml/server.py`) — simulator is deterministic without it

Full original prompt content preserved in project history; see `docs/MASTER_BUILD.md` for file-level mapping.

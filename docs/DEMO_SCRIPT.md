# Demo Script (≈5 minutes)

Use `/demo` for the interactive run. The product output is a **closed-loop merchant growth result**, not a chat score.

> “Here is where you are losing AI buyers, why, what the agent changed, how much incremental revenue those changes generated, and proof every transaction was safe.”

## Setup (30s)

1. `npm install && npm run dev`
2. Optional: `npm run ml:serve` for BLaIR ranking and reactivation scoring
3. Open http://localhost:3000/demo
4. Set `PAYMENT_MODE=demo` for the deterministic rehearsal, or
   `PAYMENT_MODE=razorpay_test` with Razorpay test credentials for a live
   test-mode payment.

The monthly impact estimate uses an explicit simulator assumption of 35%
addressable recovery until merchant traffic data is available; it is not a
claim of production uplift.

## Scene 1 — AI Commerce Growth Report (45s)

Click **Run complete demo**.

Show the report card:

- AI Commerce Score
- Buyer / qualified opportunities
- Win rate + checkout conversion
- Baseline → optimized revenue
- Incremental revenue, uplift %, optimization cost, ROI

Say:

> This is the business output — not a chatbot answer. Measurable AI commerce performance.

## Scene 2 — Why you are losing AI buyers (45s)

Read the lost-opportunity list with % and estimated lost revenue.

Say:

> Analytics said “conversion is low.” We say *what is costing money* — delivery info missing, uncompetitive price, missing attributes, weak match, checkout friction.

## Scene 3 — Growth opportunities + policy gate (60s) ⭐

Show prioritized actions with **Approve**, then the policy moment:

- ₹700 **BLOCKED**
- ₹350 **APPROVED** after explicit consent; execution status is shown by the UI

Say:

> Agents propose. Policy decides. Proposal → policy check → action → result.

## Scene 4 — Simulation + Razorpay purchase (40s)

Show before/after simulation stats and a buyer intent example, then the AI transaction card (intent → product → policy → Razorpay order).

In `razorpay_test` mode, **Run complete demo** opens the official Razorpay
Checkout after mandate approval. Use a documented Razorpay test card and verify
the returned payment ID and provider webhook before calling the order settled.

## Scene 5 — Failure → retry (40s)

In `demo` mode, show forced payment failure, classification as transient, retry
allowed, and success. In `razorpay_test` mode, use the provider's documented
decline card and show the raw provider failure code before applying retry policy.

Say:

> Track 01 requires graceful failure — not an AI blindly continuing.

## Scene 6 — Revenue recovered + audit (40s)

Finish on the **AI Commerce Impact** finale:

- Win rate before → after
- Revenue before → after
- Incremental revenue + uplift
- Agent transactions / policy violations / audited count

Then scroll the audit ledger.

Say:

> Same simulator after bounded optimizations: higher win rate, measured revenue uplift, audit completeness near 100%.

## Close (20s)

> We don’t just make merchants AI-readable. We help them **win the purchase** — Simulate → Diagnose → Optimize → Transact → Measure → Learn.

## Pitch video checklist

- [ ] Public GitHub repo
- [ ] Architecture diagram (`/architecture`)
- [ ] Screen recording of `/demo` six scenes
- [ ] Call out growth report (not a score)
- [ ] Call out lost-opportunity % + ₹ impact
- [ ] Call out policy block → approve
- [ ] Call out payment failure → retry
- [ ] Finish on revenue recovered + audit ledger

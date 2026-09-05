# AI Commerce Growth Agent — Final Readiness Checklist

Use this checklist before presenting or submitting the project. Mark an item
only after observing the behavior at runtime.

## Status legend

- `[x] PASS` — implemented and verified with evidence
- `[~] PARTIAL` — works in a limited/demo form
- `[ ] UNVERIFIED` — requires a fresh runtime or external test
- `[!] FAIL` — does not meet the requirement
- `N/A` — intentionally outside the file-backed hackathon scope

## 1. Environment and data

- [x] `npm install` completes without errors.
- [x] `.env.example` contains placeholders only; no credentials are committed.
- [ ] `.env.local` contains valid local values and is not committed.
- [x] `PAYMENT_MODE=demo` is available for deterministic rehearsal.
- [x] `PAYMENT_MODE=razorpay_test` is configured with Razorpay test
  credentials in `.env.local` (not committed).
- [x] `data/merchant-state.json` is treated as runtime state.
- [x] UCI Online Retail II training can run without an API key or paid account.
- [x] Customer identifiers are excluded from the saved reactivation training profile.
- [x] Real customer datasets are excluded from commits and public uploads.

## 2. Backend foundation

- [x] Merchant, product, policy, customer, cart, order, payment-attempt,
  mandate, webhook, optimization, simulation, and audit state contracts exist.
- [x] State is persisted through `src/lib/store.ts`.
- [x] State writes use temporary files, replacement, and a cross-process lock.
- [x] Missing policy state fails closed.
- [x] Runtime state is initialized with payment attempts, webhooks, carts, and
  experiment fields.
- [ ] Literal SQL tables, migrations, and relational foreign keys exist.
  `N/A` for the current file-backed architecture; migrate to SQLite/Postgres
  before claiming production readiness.

## 3. Commerce API

- [x] Product discovery returns deterministic data without AI decisions.
- [x] Missing product detail returns 404.
- [x] Cart creation requires authentication and persists to merchant state.
- [x] Cart lines validate product, quantity, current price, and inventory.
- [x] Cart quantities must be positive integers.
- [x] Order creation is policy- and mandate-gated.
- [x] UCP checkout includes every cart line and its quantity.
- [x] UCP order creation alias exists at `/api/ucp/orders`.
- [x] Malformed predictable requests return 400 rather than 500.
- [x] Order status can be retrieved by local or provider order ID.

## 4. Agent-readable catalog

- [x] `GET /agent/catalog.json` is public and read-only.
- [x] Product detail feed exists at `/agent/catalog/{product_id}.json`.
- [x] Feed includes price, stock, delivery, media, eligibility, and timestamp.
- [x] Out-of-stock items remain visible with checkout disabled.
- [x] Non-searchable products are excluded from list results.
- [x] `category`, `updated_since`, `limit`, and `offset` filters work.
- [x] `limit` is capped at 500; invalid pagination returns 400.
- [x] Future `updated_since` returns an empty list.
- [x] Malformed products are skipped with a warning.
- [x] Feed uses live policy state for `max_agent_discount`.
- [x] Feed does not call the policy engine or write audit events.
- [x] Seeded catalog categories match demo intents and produce a nonzero
  baseline win rate.
- [ ] Feed reads and policy reads are backed by a real database transaction.
  `N/A` for the file-backed demo.

## 5. Simulator and experiments

- [x] Eligibility checks are deterministic and rule-based.
- [x] Intent generation uses and records seed `42`.
- [x] Zero/negative budget does not crash the simulator.
- [x] Past deadlines, unsupported cities, and missing delivery data classify
  as delivery losses.
- [x] No eligible product returns a structured result.
- [x] Ranking ties use deterministic product-ID ordering.
- [x] Baseline and treatment use the same persisted intent IDs.
- [x] Concurrent full runs are rejected by the experiment lock.
- [x] The default interactive run uses 100 intents.
- [x] A 400-intent demo completes successfully.
- [x] A fresh 1,000-intent validation run completed in 3,396.31 ms; output is
  recorded in `artifacts/validation/1000-intent-timing.json`.
- [x] Full report object reproducibility is verified for explicit deterministic
  offline validation runs (`seed=42`); the report is recorded in
  `artifacts/validation/1000-intent-report.json`.

## 6. Loss diagnosis

- [x] Classification is deterministic and rule-based.
- [x] Every non-conversion receives one granular loss reason.
- [x] Every result also exposes one canonical category: PRICE, INVENTORY,
  DELIVERY, PRODUCT_ATTRIBUTE, RELEVANCE, POLICY, CHECKOUT, or PAYMENT.
- [x] Diagnosis includes count, percentage, recommendation, affected products,
  and estimated impact.
- [~] Estimated impact is simulator-based and uses the documented 35%
  addressable-recovery assumption; it is not production revenue.

## 7. Governance, policy, and mandates

- [x] Every discount, bundle, order, and retry proposal creates a mandate.
- [x] Missing/invalid policy fails closed.
- [x] Missing monetary fields are rejected.
- [x] Zero and negative discounts are rejected.
- [x] Exact policy boundaries are evaluated against configured limits.
- [x] Mandates capture policy version, immutable snapshot, snapshot hash,
  action hash, expiry, approval state, and model version.
- [x] Mandates cannot be approved after expiry.
- [x] Rejected and executed mandates are terminal.
- [x] An approved mandate cannot be reused for another product, amount, order,
  or payment attempt.
- [x] Concurrent state writes are serialized by the file-backed lock.
- [x] Policy decisions produce audit events.
- [x] Growth agents propose consent-gated actions without auto-approval.
- [x] Approval requires the authenticated mandate endpoint.
- [x] Demo approval controls call the real approval endpoint.

## 8. Payment and Razorpay integration

- [x] Demo and Razorpay test adapters are selected through `PAYMENT_MODE`.
- [x] Demo payment success and forced timeout paths use the same policy,
  mandate, webhook, inventory, and audit settlement path.
- [x] Payment attempt IDs and idempotency keys are derived from mandate/order
  identity and retry number.
- [x] Razorpay webhook signatures use the official SDK utility in test mode.
- [x] Demo webhook signatures use constant-time HMAC verification.
- [x] Invalid webhook signatures return 401 and create a security audit event.
- [x] Webhook event IDs are deduplicated.
- [x] Unknown webhook event types cause no state change.
- [x] Webhook amount, currency, order, and mandate values are validated.
- [x] Late provider webhooks remain authoritative over synchronous responses.
- [x] Payment reconciliation and abandonment paths exist.
- [x] Inventory is adjusted exactly once after settlement.
- [~] A real Razorpay browser checkout produced order
  `order_TW4U9WBY7pNl3J` and payment `pay_TW4Yn694PlkG7l`; reconciliation
  observed the provider payment as paid, but the capture call returned
  `gateway_error` and a provider-signed webhook was not observed.
- [~] The browser completed the hosted Razorpay test checkout, but the
  application settlement remains incomplete until a signed webhook is received.

## 9. Failure recovery

- [x] Failures classify as transient, retryable, user_action_required, or
  terminal.
- [x] Unknown provider failure codes default to user action required.
- [x] Raw provider failure codes are preserved.
- [x] Retry is legal only from a failed order.
- [x] Retry count is bounded by `max_payment_retries`.
- [x] Failed-payment mandates cannot be reused.
- [x] Forced demo failure is repeatable and classified as transient.
- [ ] UNVERIFIED — A documented Razorpay decline card has not yet been run;
  the successful card's provider failure/recovery path is not a substitute.
- [x] Retry success and safe abort are both represented in state and audit.

## 10. Audit ledger

- [x] Money actions, mandate events, payment events, model scoring events,
  and security rejection events are audited.
- [x] Audit events contain `event_hash`, `prev_hash`, and timestamps.
- [x] The internal verifier validates the full chain.
- [x] The external verifier validates the persisted chain.
- [x] Deliberately modifying an event is detected by
  `npm run test:audit-tamper`.
- [x] Audit records are not truncated during normal state writes.
- [x] State mutation and audit persistence share the same local write unit.
- [x] Model-driven events carry `model_version` when a model is available.
- [~] Provider-side network effects cannot be made atomically transactional
  with a JSON file; reconcile through webhook/polling.

## 11. Growth agents

- [x] Pricing, offer, upsell, and catalog responsibilities remain separated.
- [x] Agents propose; the policy engine decides.
- [x] Expected profit, not discount size alone, drives offer selection.
- [x] Out-of-policy proposals remain visible as BLOCKED decisions.
- [x] Non-profitable proposals are not submitted for execution.
- [x] No-candidate upsell paths return cleanly.
- [x] Offer scoring invokes the reactivation model when available.
- [x] Fallback scoring is deterministic and recorded.
- [x] Bundle spend is included in campaign-budget accounting.
- [~] A consent-approved growth proposal is recorded as approved; applying
  the resulting catalog mutation requires the next authenticated execution
  step rather than internal auto-approval.

## 12. Real-data reactivation ML

- [x] Training source is actual UCI Online Retail II data.
- [x] Missing customer IDs are excluded and counted.
- [x] Cancelled invoices are excluded.
- [x] Non-product codes are excluded explicitly.
- [x] Non-positive quantity and price rows are excluded.
- [x] GBP is converted to INR using documented fixed rate `105.0`.
- [x] Description text receives approximate category bucketing.
- [x] Features use only transactions at or before cutoff `T`.
- [x] Labels use only transactions after `T` and within window `W`.
- [x] Temporal leakage assertions pass.
- [x] Train/test split is customer-disjoint, stratified, and seeded.
- [x] Model is `LogisticRegression(max_iter=1000)`.
- [x] `fit()` is executed and the artifact is loaded by inference.
- [x] Train/test AUC, log-loss, precision, recall, threshold, and decile
  calibration are reported.
- [x] Probabilities are clipped before log-loss.
- [x] Near-chance and suspiciously-high AUC flags are recorded.
- [x] Model version includes snapshot hash and training timestamp.
- [x] Fewer than 1,000 eligible customers skips training to the heuristic.
- [x] Missing/corrupt models fail closed to the heuristic.
- [x] Cold-start customers use the deterministic fallback.
- [x] Live Offer Agent scoring and model version are visible in audit.
- [x] Verified training result: 802,696 valid rows, 4,945 customers,
  test AUC 0.7708, test log-loss 0.5609, zero customer overlap.

## 13. Frontend and dashboard

- [x] Dashboard displays computed KPI, funnel, loss, policy, catalog, and ML
  values.
- [x] Dashboard has a real “Run AI Commerce Experiment” action.
- [x] Demo uses a responsive 100-intent default.
- [x] Demo approval button calls the real mandate endpoint.
- [x] Failure UI reads actual order classification and outcome.
- [x] Audit UI displays event reason, outcome, mandate, model, and hash data.
- [x] Catalog/intent taxonomy produces a visible nonzero baseline.
- [~] The current dashboard is a consolidated screen rather than separate
  routed Lost Opportunities, Agent Actions, and Transactions screens.
- [x] No simulated payment is labeled as settled AI revenue.
- [~] Simulator impact estimates remain clearly assumption-based.

## 14. Authentication and security

- [x] Mutating checkout, mandate, reset, optimize, retry, cart, and ML-control
  routes require API-key authentication.
- [x] Agent identity is derived server-side and forged identity is rejected.
- [x] Catalog discovery remains public and read-only.
- [x] Razorpay SDK access is isolated to the payment adapter.
- [x] Free-text intent input is validated with Zod.
- [x] ML rank input and reload controls are protected and validated.
- [~] Browser demo authentication uses the shared demo key; add real merchant
  sessions and tenant binding before production deployment.
- [ ] Production merchant/user authentication and multi-tenant isolation exist.

## 15. State-machine integrity

- [x] Mandate approval, rejection, expiry checks, execution, and terminal
  guards are implemented.
- [x] Order transitions are centralized and terminal orders cannot regress.
- [x] Failed orders can retry only under classifier and policy limits.
- [x] Payment-pending orders have reconciliation/abandonment handling.
- [~] Automatic background expiry scheduling is not present; expiry is enforced
  when the object is accessed.

## 16. Automated verification

- [x] `npm run lint`
- [x] `npm test` — 14 Python tests passed
- [x] `npm run build`
- [x] `npm run test:governance`
- [x] `npm run demo:api`
- [x] `npm run verify:audit`
- [x] `npm run test:audit-tamper`
- [x] Reactivation model training against UCI data
- [x] Live ML `/health` and `/reactivation` calls
- [x] Live Offer Agent model-version audit trace
- [~] Real Razorpay test-mode order/payment observed:
  `order_TW4U9WBY7pNl3J` / `pay_TW4Yn694PlkG7l`; signed webhook verification
  remains unverified.

## 17. Final rehearsal

- [x] Demo produces a nonzero baseline and treatment delta: `50% → 85%`.
- [x] Over-limit discount is visibly blocked.
- [x] Bounded discount proposal is visible with consent state.
- [x] Checkout mandate approval is explicit.
- [x] Forced payment failure is classified and recovered by retry.
- [x] Audit verifier passes after the full demo.
- [x] Audit tamper test catches a modified event.
- [x] ML training and leakage checks have been run against real UCI data.
- [x] Mandate cross-order binding rejection is tested.
- [x] Unauthenticated protected request is rejected.
- [ ] UNVERIFIED — Successful browser checkout was run, but the real
  decline-card rehearsal and signed webhook evidence remain outstanding.

## Final decision

- **Demo readiness:** PASS for explicit `PAYMENT_MODE=demo`.
- **Razorpay test-mode readiness:** PARTIAL — real order/payment evidence exists
  (`order_TW4U9WBY7pNl3J` / `pay_TW4Yn694PlkG7l`), but signed webhook delivery
  and decline-card recovery remain unverified.
- **Production readiness:** FAIL until real authentication, tenant isolation,
  durable transactional storage, and external payment rehearsal are added.

## Commands for presentation day

```powershell
$env:PAYMENT_MODE="demo"
npm run dev
npm run ml:serve
```

In another terminal:

```powershell
$env:NEXT_PUBLIC_APP_URL="http://localhost:3000"
npm run test:governance
npm run demo:api
npm run verify:audit
```

Never claim a real Razorpay transaction unless the test-mode checkout was
actually completed and observed that day.

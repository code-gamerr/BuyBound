# FINAL END-TO-END CHECKLIST — AI Commerce Growth Agent

How to use this: go through top to bottom, in order. Only check a box after you've actually run the thing and observed the result — not because the code looks like it should work. This consolidates every requirement from the master build prompt, the edge-case spec, the real-data ML pipeline spec, and the audit findings into one pass/fail list.

---

## 1. Data model / backend foundation

- [ ] `merchants` table exists
- [ ] `products` table exists with id, merchant_id, category, title, description, price, margin, attributes
- [ ] `product_variants` table exists (sku, size, color, price_override)
- [ ] `inventory` table exists (sku, stock_qty, warehouse, updated_at)
- [ ] `delivery_rules` table exists (destination_zone, eta_days, serviceable)
- [ ] `merchant_policies` table exists (max_discount, max_order_value, max_campaign_budget, max_payment_retries, requires_user_confirmation)
- [ ] `customers` table exists
- [ ] `carts` and cart-item tables exist
- [ ] `orders` and `order_items` tables exist
- [ ] `payments` table exists, including an `idempotency_key` column
- [ ] `mandates` table exists with mandate_id, agent_id, merchant_id, scope, proposed_action, policy_result, reason, requires_confirmation, user_approval_status, policy_version, created_at, expires_at
- [ ] `audit_events` table exists with event_hash, prev_hash, sequence number
- [ ] All migrations run cleanly on a fresh, empty database
- [ ] Foreign keys enforced where they logically apply (order → cart, order_item → order, payment → order, mandate → merchant)

## 2. Commerce core API endpoints

- [ ] `GET /products` returns the list, deterministic, no AI involved
- [ ] `GET /products/{id}` returns a single product, 404 if missing
- [ ] `POST /cart` creates a cart
- [ ] `POST /cart/items` adds an item, validates product exists and has stock
- [ ] `POST /orders` creates an order from a cart
- [ ] `GET /orders/{id}` returns order state
- [ ] Every endpoint returns 400 on malformed input, never 500 on a predictable bad request

## 3. Agent-readable catalog feed

- [ ] `GET /agent/catalog.json` implemented
- [ ] `GET /agent/catalog/{product_id}.json` implemented
- [ ] Response fields match spec: id, title (≤150 chars), description (≤5000 chars), category, price{amount,currency}, availability{in_stock,quantity}, delivery{eta_days,serviceable}, media{image_url}, eligibility{enable_search,enable_checkout,max_agent_discount}, updated_at
- [ ] `max_agent_discount` reads live from the same `merchant_policies` row the policy engine consults — no separate cached copy
- [ ] Products with `enable_search: false` fully excluded from the list response (not flagged and returned)
- [ ] Out-of-stock products included with `in_stock: false` and `enable_checkout: false`
- [ ] `Cache-Control: max-age=60` header present
- [ ] `category` query filter works
- [ ] `updated_since` filter works; a future timestamp returns an empty array
- [ ] `limit`/`offset` pagination works; `limit <= 0` or `offset < 0` returns 400, not 200
- [ ] `limit` capped at 500 max
- [ ] Product deleted between a list call and a detail call → detail call returns 404 cleanly
- [ ] A malformed catalog record is excluded with a logged warning, and does not crash the whole feed
- [ ] Feed read happens inside one consistent transaction — no partially-updated policy value can leak into a single response
- [ ] This endpoint never calls the policy engine and never writes to the audit ledger
- [ ] Feed categories/products actually match what the buyer simulator and demo intents request (no silent taxonomy mismatch between the seeded catalog and the demo scenarios)

## 4. Buyer intent simulator & experimentation

- [ ] Eligibility filtering is deterministic and rule-based, documented as such (not disguised as ML)
- [ ] Random intent generation uses a fixed, logged seed
- [ ] An intent with no eligible product returns a clean "no eligible products" result, not an exception
- [ ] `budget_max` of zero or negative is handled without crashing
- [ ] A `delivery_deadline` in the past is automatically categorized as a `DELIVERY` loss
- [ ] `BuyerIntent` includes explicit delivery-city and delivery-deadline fields (not silently absent)
- [ ] An unsupported delivery city is treated as non-serviceable → `DELIVERY` loss, not a lookup error
- [ ] Ranking ties are broken deterministically (e.g. lowest product_id) so reruns are reproducible
- [ ] Baseline and treatment experiment runs use the exact same persisted intent set (identical IDs) — verified with an automated assertion, not eyeballed
- [ ] A 1,000-intent run completes in a reasonable time for offline validation
- [ ] Rerunning with the same seed produces the same result every time

## 5. Lost-opportunity classification

- [ ] Every non-conversion is labeled with exactly one category: PRICE, INVENTORY, DELIVERY, PRODUCT_ATTRIBUTE, RELEVANCE, POLICY, CHECKOUT, PAYMENT
- [ ] Classification logic is deterministic/rule-based and documented as such

## 6. Governance kernel — policy engine

- [ ] Every proposed money-affecting action is represented as a mandate object, not a bare function call
- [ ] Mandate includes mandate_id, agent_id, merchant_id, scope, proposed_action, policy_result, reason, requires_confirmation, user_approval_status, policy_version, created_at, expires_at
- [ ] A merchant with no policy configured → **fails closed** (blocks by default), verified with a test
- [ ] The `max_discount` boundary condition (exactly at the limit) is explicitly defined and tested
- [ ] A proposed action missing a required field returns a validation error, never silently defaults to zero
- [ ] Negative or zero discount amounts are rejected
- [ ] Two mandates proposed concurrently for the same order are protected against a double-approval race (unique constraint or optimistic lock)
- [ ] A mandate that expires before approval cannot be approved; a fresh mandate must be proposed
- [ ] A rejected mandate is terminal — no retry, no reuse
- [ ] `policy_version` is captured on the mandate at proposal time; a later policy edit does not silently change a pending mandate's evaluation
- [ ] Every ALLOW or BLOCK decision writes exactly one audit event
- [ ] A mandate is bound to a specific product/amount/order/attempt via a stored action hash — verified with a test that an approved mandate is rejected if presented against a different order or amount

## 7. Consent layer

- [ ] Mandates with `requires_confirmation: true` pause execution until an explicit approval call
- [ ] An omitted/missing consent field defaults to `false`, never `true`
- [ ] Approval only happens through an authenticated endpoint, never inferred from client-side UI state alone
- [ ] The dashboard's "Approve" button actually calls the real mandate-approval endpoint, not just a local UI state change

## 8. Razorpay payment integration

- [ ] Running against real Razorpay test-mode credentials, not permanently defaulted to a demo payment path
- [ ] Explicit `demo` vs `razorpay_test` adapter selection via configuration, not a hardcoded always-demo call
- [ ] Idempotency key derived from mandate_id + attempt number for every order/payment creation call
- [ ] Webhook signature verified using Razorpay's verification utility with constant-time comparison
- [ ] An invalid webhook signature is rejected and logged as a security-relevant audit event
- [ ] Webhook event IDs are stored and deduplicated — a replayed webhook is a no-op
- [ ] Unknown/unrecognized webhook event types cause no state change and are logged/alerted — never defaulted to "paid"
- [ ] Webhook amount and currency are validated against the order before any state change is applied
- [ ] Order state machine implemented: created → payment_pending → paid | failed → retrying → terminal
- [ ] Webhook-reported status is authoritative over any synchronous API response in a race
- [ ] A payment that succeeds without a corresponding webhook is reconciled via a polling fallback after a timeout
- [ ] An abandoned checkout (order created, never paid) times out to an explicit terminal state rather than staying `payment_pending` indefinitely
- [ ] The amount actually charged by Razorpay is checked against the approved mandate's amount; a mismatch blocks completion and raises a critical audit event
- [ ] At least one real end-to-end Razorpay test-mode transaction has actually been executed and observed to succeed — not just reviewed in code

## 9. Failure recovery

- [ ] Every payment failure is classified into exactly one of: transient, retryable, user_action_required, terminal
- [ ] An unrecognized Razorpay failure code defaults conservatively to `user_action_required`, never assumed retryable
- [ ] Retry is only legal from a `failed` + `retryable` state — not from `paid` or newly-created orders
- [ ] The real failure code is preserved separately from its classification, never overwritten with a generic placeholder
- [ ] Retries stop at `max_payment_retries`; no infinite retry loop is possible
- [ ] A mandate cannot be reused after a failed payment tied to it — a fresh mandate is required
- [ ] At least one payment failure can be triggered reliably and repeatably using a documented Razorpay test-mode decline card, for use in the live demo

## 10. Audit ledger

- [ ] Every action (ALLOW, BLOCK, payment event, failure, mandate event, model-prediction event) produces exactly one audit event
- [ ] `event_hash` is computed over the event's fields plus `prev_hash`, forming a hash chain
- [ ] A verification script exists that can detect a deliberately broken or tampered chain
- [ ] The audit table is not truncated in a way that breaks verification back to genesis (or is checkpointed with a preserved genesis hash if archived)
- [ ] Concurrent writes do not corrupt the hash chain (single-writer path or equivalent safeguard in place)
- [ ] The audit write is part of the same atomic unit as its triggering action — the action never completes if its audit write fails
- [ ] `model_version` is attached to any audit event produced from an ML prediction
- [ ] A full, human-readable trail exists for both a happy-path transaction and a deliberately induced failure

## 11. Offer / upsell agents

- [ ] The agent never directly applies a discount or calls Razorpay — every proposed action becomes a mandate first
- [ ] The optimization objective is expected profit, never discount size or basket size alone
- [ ] If the "optimal" action exceeds the policy limit, the mandate is still submitted (so the block is visible) and the agent handles the BLOCK response gracefully — no crash, no infinite re-proposal loop
- [ ] When no upsell candidate clears the expected-value threshold, the agent returns "no upsell recommended" cleanly
- [ ] A negative or zero expected incremental profit results in no recommended action
- [ ] The offer agent actually calls the trained propensity model for its conversion estimate — confirmed via a log/trace, not assumed from code structure
- [ ] A documented, clearly-labeled fallback (elasticity formula or equivalent heuristic) exists and activates when the trained model is unavailable

## 12. ML pipeline — real data (customer reactivation propensity)

- [ ] Data source confirmed working with zero API key, login, or paid access: UCI Online Retail II via `ucimlrepo` or direct file download
- [ ] Rows with missing Customer ID are excluded, and the excluded count is logged
- [ ] Cancelled invoices (Invoice starting with `C`) are excluded from positive-purchase signal
- [ ] Non-product stock codes (POST, DOT, M, BANK CHARGES, etc.) are filtered via an explicit exclusion list
- [ ] Rows with negative quantity or price are excluded from RFM aggregates
- [ ] A currency conversion (GBP → INR) is applied and documented as a fixed rate, never claimed as live FX
- [ ] Category is bucketed from product `Description` text and explicitly documented as approximate, not authoritative
- [ ] Features (recency_days, frequency, monetary_total, avg_order_value, tenure_days, distinct_products, country) are computed strictly using transactions before cutoff date T
- [ ] The label (`will_purchase_again`) is computed strictly from transactions after T and within window W
- [ ] An automated temporal-leakage test passes: no feature-contributing transaction date exceeds T; no label-contributing transaction date is at or before T
- [ ] Train/test split is done at the customer level (one row per customer), stratified by label, with a fixed and logged random seed
- [ ] An automated test confirms no customer ID appears in both the train and test sets
- [ ] The model is `LogisticRegression(max_iter=1000)` — not a black-box model being presented as the explainable one
- [ ] `model.fit()` is actually called and verified, not stubbed
- [ ] Reported metrics include: train AUC, test AUC, train log-loss, test log-loss, precision and recall at the actual operating threshold used by the offer agent, and calibration by decile
- [ ] Predicted probabilities are clipped before computing log-loss to avoid undefined values at 0 or 1
- [ ] Test AUC is checked against both failure directions: near 0.5 (flag as no real signal) and above ~0.95 (flag as probable leakage)
- [ ] `model_version` metadata (training snapshot hash + timestamp) is saved and propagated into every mandate and audit event that uses this model's output
- [ ] Fallback: fewer than ~1,000 labeled eligible customers → training is skipped, deterministic fallback used, and this is logged
- [ ] Fallback: missing or corrupt model file at inference time → fails closed to the fallback, logs the failure, does not crash the offer agent
- [ ] Fallback: a cold-start customer/product/category with no relevant history → deterministic fallback used for that case
- [ ] The live inference path is actually invoked by the offer agent at runtime — traced or logged, not assumed
- [ ] No illustrative example numbers from any spec document are hardcoded anywhere in the actual code — all reported values are computed from the real run

## 13. Frontend / dashboard

- [ ] Overview screen shows AI revenue, AI win rate, revenue uplift, and AI opportunities — all reading real computed values
- [ ] Lost Opportunities screen shows a real breakdown by category, not placeholder numbers
- [ ] Agent Actions screen shows actual mandates proposed, with their real ALLOW/BLOCK outcome and reason
- [ ] Audit/Transactions screen shows the full, real, readable audit timeline matching the actual `audit_events` table
- [ ] The "Run AI Commerce Experiment" button triggers the real pipeline end to end (generate → baseline → diagnose → propose → policy check → apply → re-run → compare) — not a canned or mocked response
- [ ] The demo approval button calls the real mandate-approval endpoint (cross-check against Section 7)
- [ ] Failure/retry UI reflects the actual classification and outcome of the real attempt, not hardcoded text
- [ ] The live demo uses a smaller default intent count (e.g. 100) for responsiveness; a larger validation run remains available separately
- [ ] Concurrent experiment runs are isolated by run ID with no shared-state corruption
- [ ] No number displayed anywhere in the UI is unbacked by a real query or computation

## 14. Authentication / security

- [ ] All mutating endpoints (checkout, mandates, merchant config, payment retry) require API-key or equivalent authentication
- [ ] Agent/merchant identity is bound server-side from authenticated credentials, never trusted from a client-supplied field
- [ ] The catalog feed remains intentionally public and read-only
- [ ] A repository-wide search confirms there is no direct code path from any agent to the Razorpay SDK or to order-creation logic that bypasses mandate evaluation
- [ ] Any free-text buyer-intent parsing validates and sanitizes extracted fields before they reach a database query

## 15. State machine integrity

- [ ] Mandate states (proposed → approved/rejected/expired → consumed) are all reachable, and every terminal state is genuinely terminal
- [ ] Order states (created → payment_pending → paid/failed/abandoned) are all reachable, and every terminal state is genuinely terminal
- [ ] No object can remain indefinitely in a non-terminal state with nothing that will ever resolve it (timeout, retry exhaustion, or explicit action all lead somewhere final)

## 16. Test coverage

- [ ] Automated tests exist and pass for: ML leakage/temporal-isolation assertion, ML fallback triggers, model_version propagation, policy max-discount boundary, fail-closed on missing policy, mandate expiry/rejection/binding, webhook signature rejection, webhook deduplication, payment replay guard, payment reconciliation, audit write-failure atomicity, audit hash-chain tamper detection, identical experiment population, divide-by-zero guards in metrics, catalog pagination/validation, future `updated_since`
- [ ] `npm test` / `pytest` actually collects and runs tests — not zero
- [ ] The full test suite is run at least once immediately before demo day, not just at some earlier point in development

## 17. Final pre-demo rehearsal

- [ ] Full smoke run produces a nonzero baseline win rate and a nonzero, honestly-computed treatment delta
- [ ] A live policy block is demonstrated: an over-limit discount is proposed, blocked, and the reason is shown
- [ ] The agent re-proposes within bounds, gets approved, and a payment attempt is made
- [ ] The scripted payment failure triggers reliably via a specific test card, is classified correctly, retried, and succeeds
- [ ] The full audit trail for the above sequence is displayed and is genuinely human-readable
- [ ] The audit hash-chain verifier is run live and passes
- [ ] The ML training pipeline is run fresh against the real dataset, the leakage assertion passes, and real metrics are shown
- [ ] A live test confirms a mandate approved for one order is rejected when presented against a different order
- [ ] A live test confirms an unauthenticated request to a protected endpoint is rejected
- [ ] Every number on every dashboard screen has been traced back to its real source — no leftover illustrative example values from any spec document
- [ ] The team has agreed on a truthful one-sentence answer for anything not fully fixed (e.g. "payment runs in an explicit demo mode for this presentation; the Razorpay test-mode path is implemented but not the default yet") rather than an improvised claim under questioning

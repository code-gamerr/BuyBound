// UCP-compatible order creation alias. The checkout handler owns the
// policy-gated order lifecycle and is re-used so the two surfaces cannot
// diverge on cart totals or consent behavior.
export { POST } from "../checkout/route";

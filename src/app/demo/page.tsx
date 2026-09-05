"use client";

import { useMemo, useState } from "react";
import Script from "next/script";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter, SiteShell } from "@/components/site-footer";
import { AuditTrail } from "@/components/audit-trail";
import {
  AutonomousActionCard,
  CommerceGrowthReportCard,
  FailureRecoveryCard,
  GrowthActionsCard,
  ImpactFinaleCard,
  LostOpportunityCard,
  SceneStepper,
  SimulationCard,
  TransactionProofCard,
} from "@/components/growth-report";
import type { GrowthReport } from "@/lib/growth-report";
import { apiAuthHeaders, apiJsonHeaders } from "@/lib/client-api";

type AuditEvent = {
  id: string;
  timestamp: string;
  agent_id: string;
  event_type: string;
  reason?: string;
  policy_result?: string;
  discount?: number;
  order_id?: string;
  payment_status?: string;
  failure_reason?: string;
  final_result?: string;
};

type DemoPayload = {
  ok: boolean;
  growth_report: GrowthReport;
  audit_tail: AuditEvent[];
};

type CheckoutOrder = {
  id: string;
  razorpay_order_id: string;
  amount: number;
  discount: number;
  status: string;
  retries: number;
  failure_class?: string;
  failure_code?: string;
};

const SCENES = [
  "Growth report",
  "Lost opportunities",
  "Actions + policy",
  "Simulation + purchase",
  "Failure → retry",
  "Revenue recovered",
];

const BUYER_INTENT =
  "Black running shoes under ₹4,000, size 9, delivery tomorrow";

type RazorpayCheckoutResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpayCheckoutResponse) => void;
  modal: { ondismiss: () => void };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => { open: () => void };
  }
}

function openRazorpayCheckout(
  options: Omit<RazorpayCheckoutOptions, "handler" | "modal">
) {
  return new Promise<RazorpayCheckoutResponse>((resolve, reject) => {
    if (!window.Razorpay) {
      reject(new Error("Razorpay Checkout is still loading"));
      return;
    }
    const checkout = new window.Razorpay({
      ...options,
      handler: resolve,
      modal: { ondismiss: () => reject(new Error("Checkout dismissed")) },
    });
    checkout.open();
  });
}

export default function DemoPage() {
  const [busy, setBusy] = useState(false);
  const [scene, setScene] = useState(0);
  const [report, setReport] = useState<GrowthReport | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [checkoutLog, setCheckoutLog] = useState<string[]>([]);
  const [order, setOrder] = useState<CheckoutOrder | null>(null);
  const [productName, setProductName] = useState<string | undefined>();
  const [paymentId, setPaymentId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(100);
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set());

  const auditEvents = useMemo(() => audit, [audit]);

  async function reset() {
    setBusy(true);
    setError(null);
    await fetch("/api/merchant", { method: "DELETE", headers: apiAuthHeaders });
    setReport(null);
    setAudit([]);
    setCheckoutLog([]);
    setOrder(null);
    setProductName(undefined);
    setPaymentId(undefined);
    setApprovedIds(new Set());
    setScene(0);
    setBusy(false);
  }

  async function runOptimize() {
    setBusy(true);
    setError(null);
    setScene(1);
    try {
      await fetch("/api/merchant", { method: "DELETE", headers: apiAuthHeaders });
      const res = await fetch("/api/demo/run", {
        method: "POST",
        headers: apiJsonHeaders,
        body: JSON.stringify({ count, phase: "full" }),
      });
      const json = (await res.json()) as DemoPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Demo failed");
      setReport(json.growth_report);
      setAudit(json.audit_tail ?? []);
      setApprovedIds(new Set());
      setScene(3);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Demo failed");
    } finally {
      setBusy(false);
    }
  }

  async function runCheckout(existingReport?: GrowthReport | null) {
    setBusy(true);
    setError(null);
    setScene(4);
    const log: string[] = [];
    const reportRef = existingReport ?? report;
    try {
      log.push(`Buyer intent: ${BUYER_INTENT}`);
      const merchant = await fetch("/api/merchant").then((r) => r.json());
      const shoe =
        merchant.products?.find(
          (p: {
            category: string;
            color: string;
            delivery_days: number | null;
            inventory: number;
            size?: string;
            name: string;
            id: string;
          }) =>
            p.category === "running_shoes" &&
            p.color === "black" &&
            p.delivery_days === 1 &&
            p.inventory > 0 &&
            (!p.size || p.size === "9")
        ) ??
        merchant.products?.find(
          (p: {
            category: string;
            inventory: number;
            delivery_days: number | null;
            name: string;
            id: string;
          }) =>
            p.category === "running_shoes" &&
            p.inventory > 0 &&
            p.delivery_days !== null
        ) ??
        merchant.products?.[0];

      if (!shoe) throw new Error("No product available for checkout demo");
      setProductName(shoe.name);
      log.push(`Selected ${shoe.name} (${shoe.id}) via growth agent.`);

      const isRealPayment = merchant.merchant?.payment_mode === "razorpay_test";
      const createBody = {
        product_id: shoe.id,
        buyer_intent: BUYER_INTENT,
        user_confirmed: true,
        include_upsell: true,
        force_fail: !isRealPayment,
      };
      let createRes = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: apiJsonHeaders,
        body: JSON.stringify(createBody),
      });
      let created = await createRes.json();
      if (created.mandate) {
        const approval = await fetch(
          `/api/mandates/${created.mandate.mandate_id}/approve`,
          { method: "POST", headers: apiAuthHeaders }
        );
        if (!approval.ok) throw new Error("Checkout mandate approval failed");
        createRes = await fetch("/api/checkout/create-order", {
          method: "POST",
          headers: apiJsonHeaders,
          body: JSON.stringify({
            ...createBody,
            mandate_id: created.mandate.mandate_id,
            order_id: created.mandate.proposed_action.order_id,
          }),
        });
        created = await createRes.json();
      }
      if (!createRes.ok) throw new Error(created.error || "Order create failed");

      const createdOrder: CheckoutOrder = {
        id: created.order.id,
        razorpay_order_id: created.order.razorpay_order_id,
        amount: created.order.amount,
        discount: created.order.discount,
        status: created.order.status,
        retries: created.order.retries ?? 0,
      };
      setOrder(createdOrder);
      log.push(`Policy validated → Razorpay ${createdOrder.razorpay_order_id}`);
      log.push(`Discount applied: ₹${createdOrder.discount}`);

      if (isRealPayment) {
        if (!merchant.merchant?.razorpay_key_id) {
          throw new Error("Razorpay test key ID is not available");
        }
        log.push("Opening Razorpay test checkout…");
        const checkout = await openRazorpayCheckout({
          key: merchant.merchant.razorpay_key_id,
          amount: createdOrder.amount * 100,
          currency: "INR",
          name: merchant.merchant.name ?? "BuyBound",
          description: `Checkout for ${shoe.name}`,
          order_id: createdOrder.razorpay_order_id,
        });
        setPaymentId(checkout.razorpay_payment_id);
        log.push(`Payment authorized · ${checkout.razorpay_payment_id}`);

        const payRes = await fetch("/api/checkout/pay", {
          method: "POST",
          headers: apiJsonHeaders,
          body: JSON.stringify({
            order_id: createdOrder.id,
            payment_id: checkout.razorpay_payment_id,
            signature: checkout.razorpay_signature,
          }),
        });
        const paid = await payRes.json();
        if (!payRes.ok || !paid.ok) {
          throw new Error(paid.error || paid.reason || "Razorpay payment failed");
        }
        log.push(
          paid.pending_webhook
            ? "Capture requested; waiting for provider-signed webhook…"
            : "Payment settled by Razorpay."
        );
        setCheckoutLog(log);
        setScene(6);
        const merchantAfter = await fetch("/api/merchant").then((r) => r.json());
        setAudit(merchantAfter.recent_audit ?? audit);
        if (paid.order) {
          setOrder({
            ...createdOrder,
            status: paid.order.status ?? createdOrder.status,
            retries: paid.order.retries ?? createdOrder.retries,
          });
        }
        if (reportRef) setReport(reportRef);
        return;
      }

      const payRes = await fetch("/api/checkout/pay", {
        method: "POST",
        headers: apiJsonHeaders,
        body: JSON.stringify({ order_id: createdOrder.id, force_fail: true }),
      });
      const paid = await payRes.json();
      if (paid.ok) {
        log.push("Unexpected success on forced failure path");
      } else {
        log.push(`Payment failed: ${paid.failure_reason ?? "timeout"}`);
        log.push("Failure agent classifying → checking retry policy…");
      }

      setScene(5);
      let retryRes = await fetch("/api/checkout/retry", {
        method: "POST",
        headers: apiJsonHeaders,
        body: JSON.stringify({
          order_id: createdOrder.id,
          user_confirmed: true,
        }),
      });
      let retry = await retryRes.json();
      if (retry.mandate) {
        const approval = await fetch(
          `/api/mandates/${retry.mandate.mandate_id}/approve`,
          { method: "POST", headers: apiAuthHeaders }
        );
        if (!approval.ok) throw new Error("Retry mandate approval failed");
        retryRes = await fetch("/api/checkout/retry", {
          method: "POST",
          headers: apiJsonHeaders,
          body: JSON.stringify({
            order_id: createdOrder.id,
            mandate_id: retry.mandate.mandate_id,
          }),
        });
        retry = await retryRes.json();
      }
      if (!retryRes.ok) throw new Error(retry.error || "Retry failed");

      if (retry.ok) {
        log.push("Retry policy: ALLOWED");
        log.push(`Payment successful · ${retry.payment_id}`);
        setPaymentId(retry.payment_id);
        setOrder({
          id: retry.order?.id ?? createdOrder.id,
          razorpay_order_id:
            retry.order?.razorpay_order_id ?? createdOrder.razorpay_order_id,
          amount: retry.order?.amount ?? createdOrder.amount,
          discount: retry.order?.discount ?? createdOrder.discount,
          status: retry.order?.status ?? "paid",
          retries: retry.order?.retries ?? 1,
          failure_class: retry.order?.failure_class,
          failure_code: retry.order?.failure_code,
        });
      } else {
        log.push(`Safely aborted: ${retry.reason}`);
      }

      setCheckoutLog(log);
      setScene(6);

      const merchantAfter = await fetch("/api/merchant").then((r) => r.json());
      setAudit(merchantAfter.recent_audit ?? audit);
      if (reportRef) setReport(reportRef);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed");
      setCheckoutLog(log);
    } finally {
      setBusy(false);
    }
  }

  async function runComplete() {
    setBusy(true);
    setError(null);
    setCheckoutLog([]);
    setOrder(null);
    setPaymentId(undefined);
    setScene(1);
    try {
      await fetch("/api/merchant", { method: "DELETE", headers: apiAuthHeaders });
      const res = await fetch("/api/demo/run", {
        method: "POST",
        headers: apiJsonHeaders,
        body: JSON.stringify({ count, phase: "full" }),
      });
      const json = (await res.json()) as DemoPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Demo failed");
      setReport(json.growth_report);
      setAudit(json.audit_tail ?? []);
      setApprovedIds(new Set());
      setScene(3);
      setBusy(false);
      await runCheckout(json.growth_report);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Complete demo failed");
      setBusy(false);
    }
  }

  return (
    <SiteShell>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
      />
      <SiteNav />
      <main className="page-shell flex-1 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="kicker">Closed-loop merchant output</p>
            <h1 className="display mt-1 text-4xl text-balance">
              Not a score. A growth result.
            </h1>
            <p className="mt-2 max-w-2xl text-[var(--muted)] text-pretty">
              Where you lose AI buyers, why, what the agent changed, how much
              incremental revenue those changes created, and full proof every
              transaction was safe.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm text-[var(--muted)]">
              Intents{" "}
              <input
                type="number"
                min={50}
                max={2000}
                step={50}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="field ml-1 inline-block w-24 !py-1.5"
              />
            </label>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={reset}
            >
              Reset
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              aria-busy={busy}
              onClick={runComplete}
            >
              {busy ? "Running…" : "Run complete demo"}
            </button>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={runOptimize}
            >
              1–3 only
            </button>
            <button
              type="button"
              className="btn btn-ink"
              disabled={busy || !report}
              onClick={() => runCheckout()}
            >
              4–5 only
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-4 text-sm text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}

        <SceneStepper scenes={SCENES} active={scene} />

        {!report ? (
          <div className="surface mt-8 rounded-2xl border-dashed p-8 text-center">
            <p className="display text-2xl">
              Generate the merchant growth result
            </p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--muted)] text-pretty">
              Run the complete demo to produce the BuyBound Growth Report,
              lost-opportunity analysis, policy-gated actions, Razorpay proof,
              failure recovery, and revenue-recovered finale.
            </p>
            <button
              type="button"
              className="btn btn-ink mt-6"
              disabled={busy}
              aria-busy={busy}
              onClick={runComplete}
            >
              {busy ? "Running…" : "Run complete demo"}
            </button>
          </div>
        ) : (
          <div className="mt-8 space-y-6" aria-busy={busy}>
            <CommerceGrowthReportCard report={report} />
            {scene >= 2 && <LostOpportunityCard report={report} />}
            {scene >= 3 && (
              <div className="grid gap-6 lg:grid-cols-2">
                <GrowthActionsCard
                  report={report}
                  approvedIds={approvedIds}
                  onApprove={async (id, mandateId) => {
                    if (!mandateId) {
                      setError(
                        "This action has no pending mandate to approve."
                      );
                      return;
                    }
                    const approval = await fetch(
                      `/api/mandates/${mandateId}/approve`,
                      { method: "POST", headers: apiAuthHeaders }
                    );
                    if (!approval.ok) {
                      const body = await approval.json().catch(() => ({}));
                      setError(body.error || "Mandate approval failed");
                      return;
                    }
                    setApprovedIds((prev) => new Set(prev).add(id));
                  }}
                />
                <AutonomousActionCard report={report} />
              </div>
            )}
            {scene >= 4 && (
              <div className="grid gap-6 lg:grid-cols-2">
                <SimulationCard report={report} />
                <TransactionProofCard
                  order={order}
                  productName={productName}
                  intent={BUYER_INTENT}
                  paymentId={paymentId}
                />
              </div>
            )}
            {scene >= 5 && (
              <FailureRecoveryCard log={checkoutLog} order={order} />
            )}
            {scene >= 6 && (
              <>
                <ImpactFinaleCard report={report} />
                <AuditTrail events={auditEvents} />
              </>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </SiteShell>
  );
}

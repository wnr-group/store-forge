"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { startInvoicePaymentAction, verifyInvoicePaymentAction } from "@/app/(dashboard)/dashboard/billing/actions";
import { loadRazorpay } from "@/components/storefront/checkout/razorpay";
import { APP_NAME } from "@/config/app";

/** How a checkout ended, as far as the browser can tell. Only the server knows whether a payment counts: `paid` means it said so. */
export type CheckoutOutcome = "paid" | "confirming" | "dismissed" | "failed";

/**
 * Pays one invoice with Razorpay Checkout. The server creates the Razorpay order for the amount stored on the invoice; this only opens the
 * widget with what the server returned and hands Razorpay's three success values back, which the API checks with Razorpay before it marks
 * the invoice paid (and, for a plan purchase, before the plan applies). The widget closing "successfully" proves nothing by itself, and no
 * card detail ever reaches the dashboard.
 */
export function useInvoiceCheckout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay(invoiceId: string, number: string): Promise<CheckoutOutcome> {
    setBusy(true);
    setError(null);
    try {
      const started = await startInvoicePaymentAction(invoiceId);
      if (!started.ok) {
        setError(started.error);
        return "failed";
      }
      if (!started.data) {
        setError("Could not start the payment. Please try again.");
        return "failed";
      }
      const { orderId, keyId, amountMinor, currency, invoiceNumber } = started.data;
      const Razorpay = await loadRazorpay();
      const outcome = await new Promise<CheckoutOutcome>((resolve) => {
        let settled = false;
        const done = (value: CheckoutOutcome) => {
          if (!settled) {
            settled = true;
            resolve(value);
          }
        };
        const checkout = new Razorpay({
          key: keyId,
          order_id: orderId,
          amount: amountMinor,
          currency,
          name: APP_NAME,
          description: `Invoice ${invoiceNumber}`,
          handler: async (response: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string }) => {
            const verified = await verifyInvoicePaymentAction({ razorpayOrderId: response.razorpay_order_id, razorpayPaymentId: response.razorpay_payment_id, razorpaySignature: response.razorpay_signature });
            if (!verified.ok) {
              setError(verified.error);
              return done("failed");
            }
            done(verified.data?.invoiceStatus === "paid" ? "paid" : "confirming");
          },
          modal: { ondismiss: () => done("dismissed") },
        });
        checkout.on("payment.failed", (r) => setError(r.error?.description ?? "The payment failed. You have not been charged for the invoice; try again."));
        checkout.open();
      });
      if (outcome === "paid") toast.success(`Invoice ${number} is paid. Thank you.`);
      else if (outcome === "confirming") toast.message("We received your payment and are confirming it. This page updates shortly.");
      else if (outcome === "dismissed") toast.info("Payment cancelled. You have not been charged, and you can pay whenever you are ready.");
      // Ask the server again what the plan is now: only it knows whether the payment counted.
      router.refresh();
      return outcome;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      return "failed";
    } finally {
      setBusy(false);
    }
  }

  return { pay, busy, error, clearError: () => setError(null) };
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CreditCard, Loader2, Lock } from "lucide-react";
import { startCheckoutAction, verifyCheckoutAction, verifySubscriptionAction } from "@/app/(auth)/onboarding/actions";
import { openSubscriptionCheckout } from "@/components/billing/subscription-checkout";
import { priceView, type Interval } from "@/components/landing/pricing-utils";
import { loadRazorpay } from "@/components/storefront/checkout/razorpay";
import { FormError } from "@/components/shared/form-error";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/config/app";
import { authorizationNote, RECURRING_CONSENT } from "@/lib/billing/subscription";
import type { PublicPlan } from "@/services/public-plans.service";

type Outcome = "paid" | "dismissed" | "failed";

/**
 * Authorizes automatic payments for the chosen plan with Razorpay Checkout. The server works out the price and creates the Razorpay
 * subscription; this component only opens the widget with what the server returned and hands Razorpay's three values back, which the API
 * checks with Razorpay. The store step opens only when the server says Razorpay confirmed the authorization (a free trial) or the first
 * charge: the widget closing "successfully" proves nothing by itself, and no card detail ever reaches StoreForge.
 *
 * A failed or abandoned authorization can simply be tried again: the button asks for the same subscription, so nobody needs another account.
 * A purchase that was already started as a one-time order before automatic renewal existed is still paid the old way, once.
 */
export function PaymentStep({
  plan,
  interval,
  lastFailure,
  prefill,
}: {
  plan: PublicPlan;
  interval: Interval;
  /** Why the previous attempt failed, when the API recorded it (for example a declined card). */
  lastFailure: string | null;
  prefill: { name: string; email: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(lastFailure ? `Your last payment did not go through: ${lastFailure}` : null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const price = priceView(plan, interval);
  const trial = plan.trialDays > 0;

  /** Razorpay confirms through its own events a moment after the customer authorizes: ask the server again instead of assuming. */
  function waitForConfirmation() {
    setConfirming(true);
    for (const ms of [3000, 7000, 15000, 30000]) timers.current.push(setTimeout(() => router.refresh(), ms));
    timers.current.push(setTimeout(() => setConfirming(false), 31000));
  }

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const started = await startCheckoutAction({ planCode: plan.code, billingInterval: interval });
      if (!started.ok) {
        toast.error(started.error);
        return void setError(started.error);
      }
      const checkout = started.data;
      if (!checkout) {
        toast.error("Could not start the payment. Please try again.");
        return void setError("Could not start the payment. Please try again.");
      }
      // Nothing to pay (a free plan) or already confirmed: the store step is next.
      if (!checkout.payment && !checkout.subscription) return void router.refresh();

      if (checkout.subscription) {
        const sub = checkout.subscription;
        toast.message(authorizationNote({ ...sub, billingInterval: sub.billingInterval }));
        const result = await openSubscriptionCheckout({ keyId: sub.keyId, subscriptionId: sub.subscriptionId, description: `${plan.name} plan (${interval})`, prefill });
        if (result.status === "dismissed") return void toast.info("Authorization cancelled. You have not been charged.");
        if (result.status === "failed") {
          setError(result.message);
          return void toast.error(result.message);
        }
        const verified = await verifySubscriptionAction({
          razorpayPaymentId: result.razorpayPaymentId,
          razorpaySubscriptionId: result.razorpaySubscriptionId,
          razorpaySignature: result.razorpaySignature,
        });
        if (!verified.ok) {
          setError(verified.error);
          return void toast.error(verified.error);
        }
        if (verified.data?.ready) {
          toast.success(trial ? "Authorized. Your free trial has started. Now name your store." : "Payment successful. Now name your store.");
          router.refresh();
        } else {
          // Razorpay has not confirmed yet. The page asks again; nothing is granted until it does.
          toast.message("We are confirming your authorization with Razorpay. This takes a few seconds.");
          waitForConfirmation();
        }
        return;
      }

      const Razorpay = await loadRazorpay();
      const outcome = await new Promise<Outcome>((resolve) => {
        let settled = false;
        const done = (value: Outcome) => {
          if (!settled) {
            settled = true;
            resolve(value);
          }
        };
        const widget = new Razorpay({
          key: checkout.payment!.keyId,
          order_id: checkout.payment!.orderId,
          amount: checkout.totalMinor ?? undefined,
          currency: checkout.currency ?? "INR",
          name: APP_NAME,
          description: `${plan.name} plan (${interval})`,
          prefill: { name: prefill.name, email: prefill.email },
          handler: async (response: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string }) => {
            const verified = await verifyCheckoutAction({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            if (!verified.ok) {
              setError(verified.error);
              toast.error(verified.error);
              return done("failed");
            }
            done("paid");
          },
          modal: { ondismiss: () => done("dismissed") },
        });
        widget.on("payment.failed", (r) => {
          const message = r.error?.description ?? "The payment failed. You have not been charged; please try again.";
          setError(message);
          toast.error(message);
        });
        widget.open();
      });
      // Whatever happened, ask the server again what state the purchase is in: only it knows whether the payment counts.
      if (outcome === "paid") {
        toast.success("Payment successful. Now name your store.");
        router.refresh();
      } else if (outcome === "dismissed") {
        toast.info("Payment cancelled. You have not been charged.");
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-lp-border bg-lp-soft p-4">
        <p className="text-sm text-lp-text">Your plan</p>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <p className="text-lg font-semibold text-lp-heading">{plan.name}</p>
          <p>
            <span className="text-xl font-extrabold text-lp-heading">{price.amount}</span>
            {price.per ? <span className="ml-1 text-sm text-lp-text">{price.per}</span> : null}
          </p>
        </div>
        {price.note ? <p className="mt-1 text-sm text-lp-text">{price.note}</p> : null}
        {!price.free ? <p className="mt-2 text-xs text-lp-text">Taxes, if any, are added. You will see the exact amount in Razorpay&apos;s window before you authorize.</p> : null}
        {!price.free && trial ? (
          <p className="mt-2 text-sm font-medium text-lp-heading">
            {plan.trialDays}-day free trial: you pay nothing now. Razorpay takes a small refundable amount to verify your payment method, and the first payment is taken automatically when the trial ends.
          </p>
        ) : null}
      </div>

      <FormError message={error} />
      {confirming ? (
        <p role="status" aria-live="polite" className="text-sm text-lp-text">
          Confirming your authorization with Razorpay…
        </p>
      ) : null}

      <Button type="button" size="lg" onClick={pay} disabled={busy || confirming} className="h-11 w-full rounded-full font-semibold">
        {busy || confirming ? <Loader2 className="animate-spin" aria-hidden /> : <CreditCard aria-hidden />}
        {price.free ? "Continue" : error ? "Try again" : trial ? "Start free trial" : "Authorize and pay securely"}
      </Button>
      {!price.free ? (
        <>
          <p className="text-xs text-lp-text">{RECURRING_CONSENT}</p>
          <p className="flex items-center justify-center gap-1.5 text-xs text-lp-text">
            <Lock className="size-3.5" aria-hidden /> Payments are processed by Razorpay. We never see your card details.
          </p>
        </>
      ) : null}
    </div>
  );
}

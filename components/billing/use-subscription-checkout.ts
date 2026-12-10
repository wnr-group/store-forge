"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { startSubscriptionAction, verifySubscriptionAction } from "@/app/(dashboard)/dashboard/billing/actions";
import { authorizationNote } from "@/lib/billing/subscription";
import { openSubscriptionCheckout } from "./subscription-checkout";

/** How an authorization ended, as far as the browser can tell. Only Razorpay's verified events decide whether the plan is active. */
export type AuthorizeOutcome = "authorized" | "dismissed" | "failed";

/**
 * Sets up automatic renewal from the dashboard. The server creates the Razorpay subscription for the plan (the price is never sent from
 * here); the owner authorizes recurring payments in Razorpay's window; the server then asks Razorpay what the subscription really is.
 * Because Razorpay confirms the plan through its own events a moment later, the page asks the server again a few times instead of
 * claiming success itself.
 */
export function useSubscriptionCheckout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  async function authorize(input: { planCode: string; interval: "monthly" | "yearly" }): Promise<AuthorizeOutcome> {
    setBusy(true);
    setError(null);
    try {
      const started = await startSubscriptionAction(input);
      if (!started.ok || !started.data) {
        setError(started.ok ? "Could not start automatic renewal. Please try again." : started.error);
        return "failed";
      }
      const intent = started.data;
      toast.message(authorizationNote(intent));
      const result = await openSubscriptionCheckout({ keyId: intent.keyId, subscriptionId: intent.subscriptionId, description: `${intent.planName} plan (${intent.billingInterval})` });
      if (result.status === "dismissed") {
        toast.info("Authorization cancelled. You have not been charged.");
        return "dismissed";
      }
      if (result.status === "failed") {
        setError(result.message);
        return "failed";
      }
      const verified = await verifySubscriptionAction({
        razorpayPaymentId: result.razorpayPaymentId,
        razorpaySubscriptionId: result.razorpaySubscriptionId,
        razorpaySignature: result.razorpaySignature,
      });
      if (!verified.ok) {
        setError(verified.error);
        return "failed";
      }
      toast.success("Authorized. We are confirming it with Razorpay; this page updates shortly.");
      router.refresh();
      // Razorpay's confirmation arrives a moment later: ask the server again instead of assuming.
      for (const ms of [4000, 10000, 25000]) timers.current.push(setTimeout(() => router.refresh(), ms));
      return "authorized";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      return "failed";
    } finally {
      setBusy(false);
    }
  }

  return { authorize, busy, error, clearError: () => setError(null) };
}

"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/app";
import { run } from "@/lib/actions/run";
import { invoiceIdSchema, planChangeSchema, verifyPaymentSchema, verifySubscriptionSchema } from "@/lib/validations/billing";
import { parseInput } from "@/lib/validations/parse";
import { cancelSubscription, startInvoicePayment, startPlanChange, startSubscription, verifyInvoicePayment, verifySubscription } from "@/services/billing.service";

// Tenant scope is NEVER an argument: billing.service resolves it from the validated session's Owner membership.
// The amount is NEVER an argument either: the API takes it from the stored invoice.

/** Creates the Razorpay order for an invoice. Returns only what Checkout needs (the public key id, never a secret). */
export async function startInvoicePaymentAction(invoiceId: unknown) {
  return run(() => startInvoicePayment(parseInput(invoiceIdSchema, invoiceId)), { operation: "billing.pay.start" });
}

/** Sends Razorpay's success values to the API. The invoice only becomes paid when the API says so, never because the browser did. */
export async function verifyInvoicePaymentAction(input: unknown) {
  return run(
    async () => {
      const result = await verifyInvoicePayment(parseInput(verifyPaymentSchema, input));
      revalidatePath(ROUTES.billing);
      return result;
    },
    { operation: "billing.pay.verify" },
  );
}

/**
 * The Owner chose a plan to buy. Returns the open invoice the API issued for it; the browser then pays it through the same Razorpay flow
 * as any invoice. The price is never an argument, and nothing changes about the plan until the payment is verified on the server.
 */
export async function startPlanChangeAction(input: unknown) {
  return run(
    async () => {
      const invoice = await startPlanChange(parseInput(planChangeSchema, input));
      revalidatePath(ROUTES.billing);
      return invoice;
    },
    { operation: "billing.plan.choose" },
  );
}

/**
 * The Owner chose a plan with automatic renewal. Returns only what Razorpay Checkout needs (the public key id and the subscription id).
 * The price is never an argument, and nothing about the plan changes until Razorpay confirms the authorization and the first charge.
 */
export async function startSubscriptionAction(input: unknown) {
  return run(() => startSubscription(parseInput(planChangeSchema, input)), { operation: "billing.subscription.start" });
}

/** Sends Razorpay's values to the API, which checks them with Razorpay. This reports the status; access follows Razorpay's verified events. */
export async function verifySubscriptionAction(input: unknown) {
  return run(
    async () => {
      const result = await verifySubscription(parseInput(verifySubscriptionSchema, input));
      revalidatePath(ROUTES.billing);
      return result;
    },
    { operation: "billing.subscription.verify" },
  );
}

/** Stops automatic renewal at the end of the paid period. The plan keeps working until then. */
export async function cancelSubscriptionAction() {
  return run(
    async () => {
      const result = await cancelSubscription();
      revalidatePath(ROUTES.billing);
      return result;
    },
    { operation: "billing.subscription.cancel" },
  );
}

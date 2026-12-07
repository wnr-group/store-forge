"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/app";
import { run } from "@/lib/actions/run";
import { invoiceIdSchema, planChangeSchema, verifyPaymentSchema } from "@/lib/validations/billing";
import { parseInput } from "@/lib/validations/parse";
import { startInvoicePayment, startPlanChange, verifyInvoicePayment } from "@/services/billing.service";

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

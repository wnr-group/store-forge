import { z } from "zod";

/** Razorpay Checkout's success values. The server checks all three with Razorpay; this only refuses obvious garbage. */
export const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().trim().min(1).max(100),
  razorpayPaymentId: z.string().trim().min(1).max(100),
  razorpaySignature: z.string().trim().min(1).max(200),
});

export const invoiceIdSchema = z.uuid();

export const MY_INVOICE_STATUSES = ["all", "open", "paid", "void", "overdue"] as const;
export const myInvoiceListSchema = z.object({
  status: z.enum(MY_INVOICE_STATUSES).catch("all").default("all"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

/** The plan an Owner chooses to buy from the dashboard: a code from the public plans and a billing period. The API works the price out. */
export const planChangeSchema = z.object({
  planCode: z
    .string()
    .trim()
    .max(40)
    .regex(/^[a-z0-9][a-z0-9_-]{1,38}[a-z0-9]$/, "Choose a plan"),
  interval: z.enum(["monthly", "yearly"], { error: "Choose monthly or yearly billing" }),
});

/** Razorpay Checkout's success values for a subscription authorization. The server checks all three with Razorpay; this only refuses garbage. */
export const verifySubscriptionSchema = z.object({
  razorpayPaymentId: z.string().trim().min(1).max(100),
  razorpaySubscriptionId: z.string().trim().min(1).max(100),
  razorpaySignature: z.string().trim().min(1).max(200),
});

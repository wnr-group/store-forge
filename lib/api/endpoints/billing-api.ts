import "server-only";
import { apiRequest, type ApiQuery } from "@/lib/api/client";
import type { BillingPaymentApi, InvoiceApi, InvoiceDetailApi, LimitStateApi, EntitlementSourceApi, Paged, TenantBillingApi } from "@/lib/api/endpoints/platform-business-api";

/**
 * `/billing/*` and `/entitlements` of the StoreForge API: what the signed-in organization owes StoreForge for its plan, and what its
 * plan includes. The organization id is ALWAYS passed (the API refuses these routes without it). Invoice and payment shapes are the
 * same as the Platform Admin's. Nothing here decides an amount or marks anything paid: the API does, after checking with Razorpay.
 */
export type MyEntitlementsApi = {
  planCode: string;
  planName: string;
  isUnrestricted: boolean;
  /** On the Free plan (no price for either period). */
  isFree: boolean;
  subscriptionStatus: string;
  entitled: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  features: { key: string; label: string; group: string; enabled: boolean; source: EntitlementSourceApi }[];
  limits: LimitStateApi[];
  attention: LimitStateApi[];
};

/** Whether the organization may buy a plan from the dashboard, and why not (`canceled`, `past_due`, `paid_plan_active`, `no_subscription`). */
export type PlanChangeStateApi = { allowed: boolean; reason: string | null; isFree: boolean; status: string | null };

export type PaymentIntentApi = { orderId: string; keyId: string; amountMinor: number; currency: string; invoiceNumber: string };
export type PaymentVerifiedApi = { result: string; invoiceStatus: "open" | "paid" | "void" };

export const getMyEntitlementsApi = async (organizationId: string, storage = false) =>
  (await apiRequest<MyEntitlementsApi>("/entitlements", { organizationId, query: storage ? { storage: "true" } : undefined })).data;

export const getMyBillingApi = async (organizationId: string) => (await apiRequest<TenantBillingApi>("/billing/overview", { organizationId })).data;

export const listMyInvoicesApi = async (organizationId: string, query: ApiQuery = {}): Promise<Paged<InvoiceApi>> => {
  const r = await apiRequest<InvoiceApi[]>("/billing/invoices", { organizationId, query });
  return { items: r.data, meta: r.meta ?? { page: 1, limit: r.data.length, total: r.data.length, totalPages: 1 } };
};

export const getMyInvoiceApi = async (organizationId: string, id: string) =>
  (await apiRequest<InvoiceDetailApi>(`/billing/invoices/${id}`, { organizationId })).data;

export const getPlanChangeStateApi = async (organizationId: string) =>
  (await apiRequest<PlanChangeStateApi>("/billing/plan-change", { organizationId })).data;

/** The Owner chose a plan: the API issues (or reuses) the open invoice for it at the plan's own price. Nothing changes until it is paid and verified. */
export const startPlanChangeApi = async (organizationId: string, input: { planCode: string; interval: "monthly" | "yearly" }) =>
  (await apiRequest<InvoiceApi>("/billing/plan-change", { method: "POST", json: input, organizationId })).data;

/** Creates a Razorpay order on StoreForge's own account for the full invoice amount. */
export const startInvoicePaymentApi = async (organizationId: string, id: string) =>
  (await apiRequest<PaymentIntentApi>(`/billing/invoices/${id}/pay`, { method: "POST", organizationId })).data;

/** Hands Razorpay's three values to the API, which checks the signature and asks Razorpay itself before it marks anything paid. */
export const verifyInvoicePaymentApi = async (organizationId: string, input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }) =>
  (await apiRequest<PaymentVerifiedApi>("/billing/payments/verify", { method: "POST", json: input, organizationId })).data;

/** What Razorpay Checkout needs to let the Owner authorize recurring payments (the secret never leaves the API). */
export type SubscriptionIntentApi = {
  subscriptionId: string;
  keyId: string;
  /** Charged every period, GST included. */
  amountMinor: number;
  currency: string;
  billingInterval: "monthly" | "yearly";
  planName: string;
  /** When the first regular charge happens (end of a trial, or of the period already paid). Null: at authorization. */
  firstChargeAt: string | null;
  isTrial: boolean;
};
export type SubscriptionVerifiedApi = { status: string };

export type TenantSubscriptionStatus = "created" | "authenticated" | "active" | "pending" | "halted" | "paused" | "cancelled" | "completed" | "expired" | "draft";
/** The organization's automatic renewal. `exists: false` when it was never set up. Razorpay's own ids are not part of it. */
export type TenantSubscriptionApi = {
  exists: boolean;
  status?: TenantSubscriptionStatus;
  planCode?: string;
  planName?: string;
  billingInterval?: "monthly" | "yearly";
  currency?: string;
  totalMinor?: number;
  subtotalMinor?: number;
  taxMinor?: number;
  taxRateBps?: number;
  isTrial?: boolean;
  nextChargeAt?: string | null;
  currentEnd?: string | null;
  paidCount?: number;
  remainingCount?: number;
  /** The authorized number of payments is nearly used up: authorize again before it runs out. */
  reauthorizeDue?: boolean;
  cancelRequestedAt?: string | null;
  failureDescription?: string | null;
};

export const getMySubscriptionApi = async (organizationId: string) => (await apiRequest<TenantSubscriptionApi>("/billing/subscription", { organizationId })).data;

/** Creates the Razorpay subscription for a plan. Nothing is charged or changed until the Owner authorizes it and Razorpay confirms. */
export const startSubscriptionApi = async (organizationId: string, input: { planCode: string; interval: "monthly" | "yearly" }) =>
  (await apiRequest<SubscriptionIntentApi>("/billing/subscription", { method: "POST", json: input, organizationId })).data;

/** Hands Razorpay's three values to the API, which checks the signature and asks Razorpay itself. It reports; it grants nothing. */
export const verifySubscriptionApi = async (organizationId: string, input: { razorpayPaymentId: string; razorpaySubscriptionId: string; razorpaySignature: string }) =>
  (await apiRequest<SubscriptionVerifiedApi>("/billing/subscription/verify", { method: "POST", json: input, organizationId })).data;

export const cancelSubscriptionApi = async (organizationId: string) =>
  (await apiRequest<{ cancelRequestedAt: string | null }>("/billing/subscription/cancel", { method: "POST", organizationId })).data;

export type { BillingPaymentApi };

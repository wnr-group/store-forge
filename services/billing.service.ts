import "server-only";
import { cache } from "react";
import {
  getMyBillingApi,
  getMyEntitlementsApi,
  cancelSubscriptionApi,
  getMyInvoiceApi,
  getMySubscriptionApi,
  getPlanChangeStateApi,
  listMyInvoicesApi,
  startInvoicePaymentApi,
  startPlanChangeApi,
  startSubscriptionApi,
  verifyInvoicePaymentApi,
  verifySubscriptionApi,
} from "@/lib/api/endpoints/billing-api";
import { requireActiveTenant } from "@/lib/tenant/context";

/**
 * The active organization's plan and what it owes StoreForge. Invoices, payments and paying are Owner-only: the permission is checked
 * BEFORE any API call, the tenant comes from `requireActiveTenant` (never from input), and the API and the database check again.
 * `getMyEntitlements` is for display only (menu, notices) and open to every member; the server refuses disallowed actions anyway.
 */
/** Cached per request: the layout, the page guards and the menu share one call. */
export const getMyEntitlements = cache(async (storage = false) => {
  const { tenant } = await requireActiveTenant();
  return getMyEntitlementsApi(tenant.id, storage);
});

export async function getMyBilling() {
  const { tenant } = await requireActiveTenant("billing:manage");
  return getMyBillingApi(tenant.id);
}

export async function listMyInvoices(query: { page?: number; status?: string } = {}) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return listMyInvoicesApi(tenant.id, { page: query.page, status: query.status && query.status !== "all" ? query.status : undefined, limit: 20 });
}

export async function getMyInvoice(id: string) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return getMyInvoiceApi(tenant.id, id);
}

export async function startInvoicePayment(id: string) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return startInvoicePaymentApi(tenant.id, id);
}

export async function verifyInvoicePayment(input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return verifyInvoicePaymentApi(tenant.id, input);
}

/** May this organization buy a plan from the dashboard (Free, trialing or expired), and why not. Owner only. */
export async function getPlanChangeState() {
  const { tenant } = await requireActiveTenant("billing:manage");
  return getPlanChangeStateApi(tenant.id);
}

/** Issues (or reuses) the open invoice for the chosen plan. Paying it, and the server's check of that payment, is what activates the plan. */
export async function startPlanChange(input: { planCode: string; interval: "monthly" | "yearly" }) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return startPlanChangeApi(tenant.id, input);
}

/** The organization's automatic renewal: status, next payment, what is left of the authorized payments. Owner only. */
export async function getMySubscription() {
  const { tenant } = await requireActiveTenant("billing:manage");
  return getMySubscriptionApi(tenant.id);
}

/** Creates the Razorpay subscription for a plan; the Owner then authorizes it in Razorpay Checkout. The price is never an input. */
export async function startSubscription(input: { planCode: string; interval: "monthly" | "yearly" }) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return startSubscriptionApi(tenant.id, input);
}

export async function verifySubscription(input: { razorpayPaymentId: string; razorpaySubscriptionId: string; razorpaySignature: string }) {
  const { tenant } = await requireActiveTenant("billing:manage");
  return verifySubscriptionApi(tenant.id, input);
}

export async function cancelSubscription() {
  const { tenant } = await requireActiveTenant("billing:manage");
  return cancelSubscriptionApi(tenant.id);
}

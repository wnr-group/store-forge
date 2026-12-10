import { money, shortDate } from "@/lib/admin/format";
import type { SubscriptionIntentApi, TenantSubscriptionApi } from "@/lib/api/endpoints/billing-api";

/**
 * Words for the state of an organization's automatic renewal. Status is always said in words, never by colour alone, and a state that needs
 * the Owner to do something says what. Pure, so it is tested without a screen.
 */
export type SubscriptionTone = "success" | "info" | "warning" | "danger" | "neutral";
export type SubscriptionView = { tone: SubscriptionTone; label: string; message: string | null; actionNeeded: boolean };

const every = (interval: "monthly" | "yearly" | undefined) => (interval === "yearly" ? "year" : "month");

export function subscriptionView(s: TenantSubscriptionApi | null | undefined): SubscriptionView {
  if (!s?.exists || !s.status) return { tone: "neutral", label: "Not set up", message: "Renewals are paid by hand from an invoice. Set up automatic renewal to have them paid for you.", actionNeeded: false };
  const amount = s.totalMinor !== undefined && s.currency ? money(s.totalMinor, s.currency) : null;
  const next = s.nextChargeAt ? shortDate(s.nextChargeAt) : null;
  const ends = s.currentEnd ? shortDate(s.currentEnd) : null;

  if (s.cancelRequestedAt && ["active", "authenticated", "pending", "halted", "paused"].includes(s.status))
    return { tone: "warning", label: "Ending", message: `You cancelled automatic renewal. Nothing more will be charged, and your plan stays active${ends ? ` until ${ends}` : " until the period you paid for ends"}.`, actionNeeded: false };

  switch (s.status) {
    case "draft":
    case "created":
      return { tone: "warning", label: "Waiting for authorization", message: "Automatic renewal is not on yet: the authorization was not completed. You have not been charged.", actionNeeded: true };
    case "authenticated":
      return { tone: "success", label: "Authorized", message: amount && next ? `Authorized. ${s.isTrial ? "Your free trial runs until then: the" : "The"} first automatic payment of ${amount} is taken on ${next}.` : "Authorized. Waiting for Razorpay to confirm the first payment.", actionNeeded: false };
    case "active":
      return { tone: "success", label: "On", message: amount && next ? `Next automatic payment: ${amount} on ${next}.` : amount ? `${amount} is charged every ${every(s.billingInterval)}.` : null, actionNeeded: false };
    case "pending":
      return { tone: "warning", label: "Payment failed, retrying", message: `${s.failureDescription ? `${s.failureDescription} ` : ""}Razorpay will try again over the next few days. Make sure your card or bank account can pay${amount ? ` ${amount}` : ""}; your plan stays active meanwhile.`, actionNeeded: true };
    case "halted":
      return { tone: "danger", label: "Payments stopped", message: "Razorpay could not collect your payments and has stopped trying. Pay the unpaid invoice below, or set up automatic renewal again, to keep your plan.", actionNeeded: true };
    case "paused":
      return { tone: "warning", label: "Paused", message: "Automatic payments are paused.", actionNeeded: true };
    case "cancelled":
      return { tone: "neutral", label: "Cancelled", message: "Automatic renewal is off. Pay renewal invoices by hand, or set it up again.", actionNeeded: false };
    case "completed":
      return { tone: "neutral", label: "Finished", message: "All the payments you authorized have been made. Authorize again to keep renewing automatically.", actionNeeded: true };
    default:
      return { tone: "neutral", label: s.status, message: null, actionNeeded: false };
  }
}

/** What the customer is agreeing to, in plain words, before Razorpay's window opens. */
export function authorizationNote(i: Pick<SubscriptionIntentApi, "amountMinor" | "currency" | "billingInterval" | "firstChargeAt" | "isTrial">): string {
  const amount = money(i.amountMinor, i.currency);
  const per = every(i.billingInterval);
  if (i.firstChargeAt && i.isTrial) return `Free until ${shortDate(i.firstChargeAt)}. Then ${amount} is charged automatically every ${per}, until you cancel.`;
  if (i.firstChargeAt) return `Your first automatic payment of ${amount} is on ${shortDate(i.firstChargeAt)}, when the period you already paid for ends. Then every ${per}, until you cancel.`;
  return `${amount} is charged now, then automatically every ${per}, until you cancel.`;
}

/** The standing consent line shown wherever a plan can be chosen. */
export const RECURRING_CONSENT =
  "By continuing you authorize Razorpay to charge the plan price (taxes included) automatically every month or year, until you cancel. You can cancel any time from Plan & billing, and your plan stays active until the period you paid for ends. Your card or bank details are entered in Razorpay's window and never reach Kanova Store.";

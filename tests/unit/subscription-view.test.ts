import { describe, expect, it } from "vitest";
import type { TenantSubscriptionApi } from "@/lib/api/endpoints/billing-api";
import { authorizationNote, RECURRING_CONSENT, subscriptionView } from "@/lib/billing/subscription";

const sub = (over: Partial<TenantSubscriptionApi>): TenantSubscriptionApi => ({
  exists: true,
  status: "active",
  planCode: "growth",
  planName: "Growth",
  billingInterval: "monthly",
  currency: "INR",
  totalMinor: 117_882,
  nextChargeAt: "2030-02-10T00:00:00.000Z",
  currentEnd: "2030-02-10T00:00:00.000Z",
  remainingCount: 100,
  reauthorizeDue: false,
  cancelRequestedAt: null,
  failureDescription: null,
  ...over,
});

describe("subscriptionView: every state says what is happening in words", () => {
  it("is plain when automatic renewal was never set up", () => {
    const v = subscriptionView({ exists: false });
    expect(v).toMatchObject({ label: "Not set up", actionNeeded: false });
    expect(subscriptionView(null).label).toBe("Not set up");
  });

  it("shows the amount and date of the next automatic payment when it is on", () => {
    const v = subscriptionView(sub({}));
    expect(v.label).toBe("On");
    expect(v.tone).toBe("success");
    expect(v.message).toContain("1,178.82");
    expect(v.message).toContain("2030");
  });

  it("does not claim a payment was collected for an authorization or a trial", () => {
    const v = subscriptionView(sub({ status: "authenticated", isTrial: true }));
    expect(v.label).toBe("Authorized");
    expect(v.message).toMatch(/free trial/i);
    expect(v.message).toMatch(/first automatic payment/i);
  });

  it("says an unfinished authorization has not charged anything and needs the Owner", () => {
    const v = subscriptionView(sub({ status: "created" }));
    expect(v).toMatchObject({ tone: "warning", actionNeeded: true });
    expect(v.message).toMatch(/not been charged/i);
  });

  it("tells the Owner a failed payment is being retried and the plan stays active, then that retries stopped", () => {
    const retry = subscriptionView(sub({ status: "pending", failureDescription: "Card declined." }));
    expect(retry).toMatchObject({ tone: "warning", label: "Payment failed, retrying", actionNeeded: true });
    expect(retry.message).toContain("Card declined.");
    expect(retry.message).toMatch(/plan stays active/i);
    const halted = subscriptionView(sub({ status: "halted" }));
    expect(halted).toMatchObject({ tone: "danger", actionNeeded: true });
    expect(halted.message).toMatch(/unpaid invoice/i);
  });

  it("a cancelled-at-period-end subscription says access continues until the end date and nothing more is charged", () => {
    const v = subscriptionView(sub({ cancelRequestedAt: "2030-01-15T00:00:00.000Z" }));
    expect(v.label).toBe("Ending");
    expect(v.message).toMatch(/nothing more will be charged/i);
    expect(v.message).toContain("2030");
    expect(v.actionNeeded).toBe(false);
  });

  it("offers a fresh authorization when all authorized payments were made", () => {
    expect(subscriptionView(sub({ status: "completed" }))).toMatchObject({ label: "Finished", actionNeeded: true });
  });
});

describe("authorizationNote and the consent line", () => {
  const base = { amountMinor: 58_882, currency: "INR", billingInterval: "monthly" as const };

  it("explains a free trial: free until the date, then charged automatically", () => {
    const text = authorizationNote({ ...base, firstChargeAt: "2030-03-01T00:00:00.000Z", isTrial: true });
    expect(text).toMatch(/free until/i);
    expect(text).toContain("588.82");
    expect(text).toMatch(/every month/);
  });

  it("explains an existing customer's first payment waits for the end of the period already paid", () => {
    const text = authorizationNote({ ...base, firstChargeAt: "2030-03-01T00:00:00.000Z", isTrial: false });
    expect(text).toMatch(/already paid for/i);
  });

  it("says plainly that the first payment is now when there is no later start", () => {
    expect(authorizationNote({ ...base, billingInterval: "yearly", firstChargeAt: null, isTrial: false })).toMatch(/charged now.*every year/);
  });

  it("the consent line names recurring charging, cancelling, and that card details stay with Razorpay", () => {
    expect(RECURRING_CONSENT).toMatch(/automatically/);
    expect(RECURRING_CONSENT).toMatch(/cancel any time/);
    expect(RECURRING_CONSENT).toMatch(/never reach/);
  });
});

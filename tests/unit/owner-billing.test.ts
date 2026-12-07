import { describe, expect, it } from "vitest";
import { hiddenNavHrefs, OWNER_NAV_ITEMS, NAV_ITEMS } from "@/components/dashboard/nav-config";
import { ROUTES } from "@/config/app";
import { can, canManageBilling, type Actor } from "@/lib/auth/permissions";
import { featureAccess, lockedNavItems } from "@/lib/billing/features";
import { bytesText } from "@/lib/billing/format";
import { invoiceIdSchema, myInvoiceListSchema, verifyPaymentSchema } from "@/lib/validations/billing";

const owner: Actor = { role: "owner", permissions: {} };
const staff: Actor = { role: "admin", permissions: { orders: "write", products: "write", settings: "write" } };

describe("owner billing access", () => {
  it("is for the Owner only, however much access a member has", () => {
    expect(canManageBilling(owner)).toBe(true);
    expect(canManageBilling(staff)).toBe(false);
    expect(can(staff, "billing:manage")).toBe(false);
  });
  it("lists Plan & billing in the Owner's menu and not in anyone else's", () => {
    expect(OWNER_NAV_ITEMS.some((i) => i.href === ROUTES.billing)).toBe(true);
    expect(NAV_ITEMS.some((i) => i.href === ROUTES.billing)).toBe(false);
  });
});

describe("menu follows the plan", () => {
  const FEATURES = ["discount_codes", "marketing_campaigns", "abandoned_cart_recovery", "advanced_reports"];
  const plan = (on: string[], entitled = true) => ({ entitled, features: FEATURES.map((key) => ({ key, enabled: on.includes(key) })) });
  /** The marketing and analytics entries, which are the ones these four features decide. */
  const marketing: string[] = [ROUTES.analytics, ROUTES.discounts, ROUTES.campaigns, ROUTES.abandonedCarts];
  const lockedMarketing = (p: Parameters<typeof lockedNavItems>[0]) => Object.keys(lockedNavItems(p)).filter((h) => marketing.includes(h)).sort();
  it("keeps every screen in the menu and marks only the ones whose feature is switched off", () => {
    expect(lockedMarketing(plan(["marketing_campaigns", "abandoned_cart_recovery"]))).toEqual([ROUTES.analytics, ROUTES.discounts].sort());
    expect(lockedMarketing(plan(FEATURES))).toEqual([]);
  });
  it("marks every plan-gated screen when the plan could not be read or is not active", () => {
    expect(lockedMarketing(null)).toHaveLength(4);
    expect(lockedMarketing(plan([], false))).toHaveLength(4);
    expect(lockedNavItems(null)[ROUTES.discounts]).toEqual({ feature: "discount_codes", access: "unknown" });
    expect(lockedNavItems(plan([], false))[ROUTES.discounts]).toEqual({ feature: "discount_codes", access: "inactive" });
    expect(lockedNavItems(plan([]))[ROUTES.discounts]).toEqual({ feature: "discount_codes", access: "missing" });
  });
  it("never reads an unknown plan as allowed", () => {
    expect(featureAccess(null, "discount_codes")).toBe("unknown");
    expect(featureAccess(plan([]), "discount_codes")).toBe("missing");
    expect(featureAccess(plan(["discount_codes"], false), "discount_codes")).toBe("enabled");
    expect(featureAccess(plan([], false), "discount_codes")).toBe("inactive");
    expect(featureAccess({ entitled: true, features: [] }, "multiple_staff")).toBe("missing");
  });
  it("keeps the permission-based hiding separate", () => {
    expect(hiddenNavHrefs(owner)).toEqual([]);
  });
});

describe("billing input", () => {
  it("needs a real invoice id", () => {
    expect(invoiceIdSchema.safeParse("0b9c6d1e-5f7a-4c1f-9b36-2f0d3c4e5a6b").success).toBe(true);
    for (const bad of ["", "x", "../etc", 5, null]) expect(invoiceIdSchema.safeParse(bad).success).toBe(false);
  });
  it("needs all three Razorpay values and no amount", () => {
    const ok = { razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", razorpaySignature: "abc" };
    expect(verifyPaymentSchema.safeParse(ok).success).toBe(true);
    for (const k of Object.keys(ok)) expect(verifyPaymentSchema.safeParse({ ...ok, [k]: "" }).success, k).toBe(false);
    expect(Object.keys(verifyPaymentSchema.parse({ ...ok, amount: 1 }))).not.toContain("amount");
  });
  it("falls back to safe list defaults", () => {
    expect(myInvoiceListSchema.parse({ status: "bogus", page: "-3" })).toEqual({ status: "all", page: 1 });
    expect(myInvoiceListSchema.parse({ status: "overdue", page: "2" })).toEqual({ status: "overdue", page: 2 });
  });
  it("prints storage in readable units", () => {
    expect(bytesText(512)).toBe("512 B");
    expect(bytesText(1024)).toBe("1 KB");
    expect(bytesText(1536)).toBe("1.5 KB");
    expect(bytesText(5 * 1024 ** 3)).toBe("5 GB");
  });
});

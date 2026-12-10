import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));
vi.mock("@/app/(dashboard)/dashboard/billing/actions", () => ({ startPlanChangeAction: vi.fn(), startInvoicePaymentAction: vi.fn(), verifyInvoicePaymentAction: vi.fn(), startSubscriptionAction: vi.fn(), verifySubscriptionAction: vi.fn(), cancelSubscriptionAction: vi.fn() }));
vi.mock("@/components/storefront/checkout/razorpay", () => ({ loadRazorpay: vi.fn() }));

import { UpgradeProvider } from "@/components/billing/upgrade-provider";
import { ChoosePlan } from "@/components/billing/choose-plan";
import { FeatureLocked } from "@/components/billing/feature-locked";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { NAV_ITEMS, OWNER_NAV_ITEMS } from "@/components/dashboard/nav-config";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";
import { ROUTES } from "@/config/app";
import type { MyEntitlementsApi } from "@/lib/api/endpoints/billing-api";
import { FEATURE_LABEL, hasStoreFeatures, lockedNavItems, NAV_FEATURE, STORE_FEATURES, type FeatureKey } from "@/lib/billing/features";
import { FEATURE_PITCH, lockReason, upgradeContent } from "@/lib/billing/upgrade-copy";
import type { PublicPlan } from "@/services/public-plans.service";

const ALL_KEYS = Object.keys(FEATURE_LABEL) as FeatureKey[];

/** A plan answer as the API gives it: every feature listed, the named ones on. */
const plan = (on: FeatureKey[], over: Partial<MyEntitlementsApi> = {}): MyEntitlementsApi =>
  ({
    planCode: "growth",
    planName: "Growth",
    isUnrestricted: false,
    isFree: false,
    subscriptionStatus: "active",
    entitled: true,
    trialEndsAt: null,
    currentPeriodEnd: null,
    features: ALL_KEYS.map((key) => ({ key, label: FEATURE_LABEL[key], group: "Store", enabled: on.includes(key), source: "plan" })),
    limits: [],
    attention: [],
    ...over,
  }) as MyEntitlementsApi;

const FREE = plan([], { planCode: "free", planName: "Free", isFree: true });
const EXPIRED = plan([], { subscriptionStatus: "expired", entitled: false });
const GROWTH = plan(["catalog_management", "order_management", "storefront_design", "discount_codes"]);

/** The sidebar entries that are open on every plan. Everything else in the menu needs a feature. */
const OPEN_ON_EVERY_PLAN: string[] = [ROUTES.dashboard, ROUTES.integrations, ROUTES.stores, ROUTES.settings, ROUTES.billing, ROUTES.templates];

describe("which menu entries a plan locks", () => {
  it("gives every entry of the menu either a feature or a place in the always-open list, so nothing is forgotten", () => {
    const hrefs = new Set([...NAV_ITEMS, ...OWNER_NAV_ITEMS].map((i) => i.href));
    for (const href of hrefs) expect(NAV_FEATURE[href] !== undefined || OPEN_ON_EVERY_PLAN.includes(href), href).toBe(true);
    for (const href of Object.keys(NAV_FEATURE)) expect(hrefs.has(href), `${href} is not in the menu`).toBe(true);
  });

  it("locks the products, orders, customers, the theme editor, marketing and analytics entries on the Free plan, and nothing else", () => {
    const locked = Object.keys(lockedNavItems(FREE));
    for (const href of [ROUTES.products, ROUTES.categories, ROUTES.collections, ROUTES.inventory, ROUTES.orders, ROUTES.customers, ROUTES.themeEditor, ROUTES.navigation, ROUTES.discounts, ROUTES.campaigns, ROUTES.abandonedCarts, ROUTES.analytics])
      expect(locked, href).toContain(href);
    for (const href of OPEN_ON_EVERY_PLAN) expect(locked, href).not.toContain(href);
    expect(lockedNavItems(FREE)[ROUTES.products]).toEqual({ feature: "catalog_management", access: "missing" });
  });

  it("locks only what a paid plan leaves out", () => {
    const locked = lockedNavItems(GROWTH);
    expect(locked[ROUTES.products]).toBeUndefined();
    expect(locked[ROUTES.orders]).toBeUndefined();
    expect(locked[ROUTES.templates]).toBeUndefined();
    expect(locked[ROUTES.discounts]).toBeUndefined();
    expect(locked[ROUTES.campaigns]).toBeDefined();
    expect(locked[ROUTES.analytics]).toBeDefined();
  });

  it("locks everything a lapsed subscription gave, with the reason, and keeps the always-open entries open", () => {
    const locked = lockedNavItems(EXPIRED);
    expect(locked[ROUTES.products]).toEqual({ feature: "catalog_management", access: "inactive" });
    for (const href of OPEN_ON_EVERY_PLAN) expect(locked[href], href).toBeUndefined();
  });

  it("never reads a plan it could not load as open", () => {
    expect(lockedNavItems(null)[ROUTES.orders]).toEqual({ feature: "order_management", access: "unknown" });
  });

  it("hides, not locks, an entry this member may not open at all", () => {
    expect(lockedNavItems(FREE, [ROUTES.orders])[ROUTES.orders]).toBeUndefined();
  });

  it("tells the getting-started overview from the store overview by the three store features", () => {
    expect(hasStoreFeatures(FREE)).toBe(false);
    expect(hasStoreFeatures(EXPIRED)).toBe(false);
    expect(hasStoreFeatures(null)).toBe(false);
    expect(hasStoreFeatures(GROWTH)).toBe(true);
    for (const key of STORE_FEATURES) expect(hasStoreFeatures(plan([key])), key).toBe(true);
    expect(hasStoreFeatures(plan(["discount_codes"]))).toBe(false);
  });
});

describe("what a locked feature says", () => {
  it("describes every feature, plainly and without emoji", () => {
    for (const key of ALL_KEYS) {
      const pitch = FEATURE_PITCH[key];
      expect(pitch.summary.length, key).toBeGreaterThan(10);
      expect(pitch.bullets.length, key).toBeGreaterThan(0);
      expect(JSON.stringify([pitch, FEATURE_LABEL[key]]), key).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it("offers the Owner the plans, tells everyone else who to ask, and offers nothing when the plan could not be read", () => {
    const owner = upgradeContent("catalog_management", "Catalog management", "missing", { isFree: true, isOwner: true });
    expect(owner.cta).toBe("View plans");
    expect(owner.title).toBe("Catalog management is part of a paid plan");
    expect(owner.reason).toContain("Free plan");
    const member = upgradeContent("catalog_management", "Catalog management", "missing", { isFree: true, isOwner: false });
    expect(member.cta).toBeNull();
    expect(member.ownerNote).toContain("store owner");
    const lapsed = upgradeContent("order_management", "Orders", "inactive", { isFree: false, isOwner: true });
    expect(lapsed.cta).toBe("Renew plan");
    expect(lapsed.title).toBe("Renew your plan to use Orders");
    expect(lapsed.reason).toContain("data is safe");
    const unknown = upgradeContent("order_management", "Orders", "unknown", { isFree: false, isOwner: true });
    expect(unknown.cta).toBeNull();
    expect(lockReason("unknown", { isFree: false })).toContain("could not check");
  });
});

describe("the menu with locks", () => {
  const sidebar = (locks: ReturnType<typeof lockedNavItems>) =>
    renderToStaticMarkup(createElement(UpgradeProvider, { locks, labels: {}, isOwner: true, isFree: true, children: createElement(SidebarNav, { navKey: "owner" }) }));

  it("keeps locked entries visible as buttons that carry a lock and do not navigate, and leaves open entries as links", () => {
    const html = sidebar(lockedNavItems(FREE));
    // Open entries are links.
    expect(html).toContain(`href="${ROUTES.dashboard}"`);
    expect(html).toContain(`href="${ROUTES.settings}"`);
    expect(html).toContain(`href="${ROUTES.billing}"`);
    // Locked entries are still listed, but not as links to their pages.
    for (const label of ["Products", "Orders", "Customers", "Themes", "Analytics"]) expect(html, label).toContain(label);
    expect(html).not.toContain(`href="${ROUTES.products}"`);
    expect(html).not.toContain(`href="${ROUTES.orders}"`);
    // The theme store is open to browse on every plan.
    expect(html).toContain(`href="${ROUTES.templates}"`);
    expect(html).toContain("Products, locked. Needs a paid plan");
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("lucide-lock");
  });

  it("is an ordinary menu on a plan that includes everything", () => {
    const html = sidebar({});
    expect(html).toContain(`href="${ROUTES.products}"`);
    expect(html).not.toContain("locked");
    expect(html).not.toContain("lucide-lock");
  });

  it("says a lapsed plan can be renewed", () => {
    expect(sidebar(lockedNavItems(EXPIRED))).toContain("Products, locked. Renew your plan to use it");
  });
});

describe("a locked page", () => {
  it("explains the feature, and sends the Owner to the plans", () => {
    const html = renderToStaticMarkup(createElement(FeatureLocked, { label: "Catalog management", access: "missing", isOwner: true, feature: "catalog_management", isFree: true }));
    expect(html).toContain("Catalog management is part of a paid plan");
    expect(html).toContain("You are on the Free plan");
    expect(html).toContain("Products with pictures, options, prices and stock");
    expect(html).toContain(`href="${ROUTES.billing}#plans"`);
    expect(html).toContain("View plans");
  });

  it("gives a team member no button, only who to ask", () => {
    const html = renderToStaticMarkup(createElement(FeatureLocked, { label: "Orders and customers", access: "missing", isOwner: false, feature: "order_management", isFree: true }));
    expect(html).not.toContain("href=");
    expect(html).toContain("Ask the store owner");
  });
});

describe("the overview for a customer who has not bought a plan", () => {
  const view = (p: MyEntitlementsApi | null, isOwner = true) =>
    renderToStaticMarkup(createElement(UpgradeProvider, { locks: {}, labels: {}, isOwner, isFree: p?.isFree ?? false, children: createElement(GettingStarted, { firstName: "Asha", storeName: "Blue Door", host: "blue-door.example.com", plan: p, isOwner }) }));

  it("welcomes them, shows the store and the Free plan status, and offers the plans once", () => {
    const html = view(FREE);
    expect(html).toContain("Welcome, Asha");
    expect(html).toContain("Blue Door");
    expect(html).toContain("blue-door.example.com");
    expect(html).toContain("Free plan");
    expect(html).toContain("Getting started");
    expect(html).toContain("1 of 6 steps done");
    expect(html.match(new RegExp(`href="${ROUTES.billing}#plans"`, "g"))?.length).toBeGreaterThanOrEqual(1);
  });

  it("lists what is open and what a paid plan unlocks, with the paid areas as locked buttons", () => {
    const html = view(FREE);
    expect(html).toContain("Open on every plan");
    expect(html).toContain("Unlock with a paid plan");
    for (const text of ["Catalog", "Orders and customers", "Storefront design", "Marketing", "Analytics"]) expect(html, text).toContain(text);
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain(`href="${ROUTES.settings}"`);
  });

  it("shows no figures, orders, revenue or product counts that would be invented", () => {
    const html = view(FREE);
    expect(html).not.toMatch(/revenue|₹|\$\d|0 orders|orders today|total sales|conversion/i);
  });

  it("says a lapsed subscription is expired and that nothing was lost", () => {
    const html = view(EXPIRED);
    expect(html).toContain("Subscription expired");
    expect(html).toContain("Everything you saved is kept");
    expect(html).toContain("Renew plan");
    expect(html).toContain("Nothing is deleted");
  });

  it("tells a team member to ask the owner instead of offering a purchase", () => {
    const html = view(FREE, false);
    expect(html).toContain("Only the store owner can change the plan");
    expect(html).not.toContain("View plans");
    expect(html).not.toContain(`href="${ROUTES.billing}`);
  });

  it("does not claim anything when the plan could not be read", () => {
    const html = view(null);
    expect(html).toContain("Plan unavailable");
    expect(html).toContain("could not check your plan");
  });
});

describe("choosing a plan", () => {
  const publicPlan = (over: Partial<PublicPlan>): PublicPlan =>
    ({
      code: "growth",
      name: "Growth",
      description: "For growing stores",
      currency: "INR",
      monthlyPrice: "999",
      monthlyPriceMinor: 99900,
      yearlyPrice: "9990",
      yearlyPriceMinor: 999000,
      trialDays: 0,
      features: [{ key: "catalog_management", label: "Catalog management" }],
      limits: [],
      ...over,
    }) as PublicPlan;

  const view = (plans: PublicPlan[], current = "free", active = false, lapsed = false) => renderToStaticMarkup(createElement(ChoosePlan, { plans, currentPlanCode: current, currentIsActive: active, currentLapsed: lapsed }));

  it("shows each paid plan with its price, what it includes and a button, from the plan and never the browser", () => {
    const html = view([publicPlan({}), publicPlan({ code: "scale", name: "Scale", monthlyPriceMinor: 299900, yearlyPriceMinor: 0 })]);
    expect(html).toContain("Growth");
    expect(html).toContain("Scale");
    expect(html).toContain("Catalog management");
    expect(html).toContain("Choose Growth");
    expect(html).toContain("Razorpay");
  });

  it("marks the plan that is already active and keeps it from being bought again", () => {
    const html = view([publicPlan({})], "growth", true);
    expect(html).toContain("Current plan");
    expect(html).toContain("Your current plan");
    expect(html).toContain("disabled");
  });

  it("offers a lapsed plan again as a renewal, and every other plan as a choice", () => {
    const html = view([publicPlan({}), publicPlan({ code: "scale", name: "Scale" })], "growth", false, true);
    expect(html).not.toContain("Your current plan");
    expect(html).toContain("Renew Growth");
    expect(html).toContain("Choose Scale");
  });

  it("says so when there is no plan to buy", () => {
    expect(view([])).toContain("No plans are available");
  });
});

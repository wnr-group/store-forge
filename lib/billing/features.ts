import { ROUTES } from "@/config/app";

/**
 * What the plan decides on the screens, in one place: which feature a screen needs and how to read the plan's answer.
 * Display only - the API's FeatureGuard refuses the calls whatever the screens show. The keys are the API's feature catalog.
 */
export type FeatureKey =
  | "catalog_management"
  | "order_management"
  | "storefront_design"
  | "discount_codes"
  | "abandoned_cart_recovery"
  | "marketing_campaigns"
  | "advanced_reports"
  | "google_analytics"
  | "meta_pixel"
  | "multiple_staff"
  | "shipping_integrations"
  | "online_payments";

/**
 * Menu entries that need a plan feature. They stay in the sidebar and the Ctrl+K palette, marked with a lock, when the plan lacks the
 * feature: opening one shows the upgrade dialog instead of a page the plan does not include. Entries that are not listed (Overview,
 * Stores, Integrations, Settings, Plan & billing) are open on every plan.
 */
export const NAV_FEATURE: Record<string, FeatureKey> = {
  [ROUTES.products]: "catalog_management",
  [ROUTES.categories]: "catalog_management",
  [ROUTES.collections]: "catalog_management",
  [ROUTES.inventory]: "catalog_management",
  [ROUTES.orders]: "order_management",
  [ROUTES.customers]: "order_management",
  [ROUTES.shipping]: "order_management",
  [ROUTES.taxes]: "order_management",
  [ROUTES.templates]: "storefront_design",
  [ROUTES.themeEditor]: "storefront_design",
  [ROUTES.navigation]: "storefront_design",
  [ROUTES.discounts]: "discount_codes",
  [ROUTES.campaigns]: "marketing_campaigns",
  [ROUTES.abandonedCarts]: "abandoned_cart_recovery",
  [ROUTES.analytics]: "advanced_reports",
  // The Payments screen holds cash-on-delivery and the payment ledger (order management); online payments is a section of it with its own check.
  [ROUTES.payments]: "order_management",
  [ROUTES.team]: "multiple_staff",
};

/** The feature each integration provider needs (the API's PROVIDER_FEATURE). */
export const PROVIDER_FEATURE: Record<string, FeatureKey> = { ga4: "google_analytics", meta_pixel: "meta_pixel" };

/** Names for the "not included" screen, in case the plan's own answer cannot be read. */
export const FEATURE_LABEL: Record<FeatureKey, string> = {
  catalog_management: "Catalog management",
  order_management: "Orders and customers",
  storefront_design: "Storefront design",
  discount_codes: "Discount codes and coupons",
  abandoned_cart_recovery: "Abandoned cart recovery",
  marketing_campaigns: "Marketing campaigns",
  advanced_reports: "Advanced reports",
  google_analytics: "Google Analytics",
  meta_pixel: "Meta Pixel",
  multiple_staff: "Multiple team members",
  shipping_integrations: "Shipping carrier integrations",
  online_payments: "Online payments",
};

type PlanAnswer = { entitled: boolean; features: { key: string; enabled: boolean }[] };

/**
 * `enabled`: the plan includes it. `inactive`: the subscription is not active, so nothing paid is on. `missing`: the plan lacks it.
 * `unknown`: the plan could not be read - treated as NOT allowed, so a failed lookup never opens a screen.
 */
export type FeatureAccess = "enabled" | "inactive" | "missing" | "unknown";

export function featureAccess(plan: PlanAnswer | null | undefined, key: FeatureKey): FeatureAccess {
  if (!plan) return "unknown";
  if (plan.features.find((f) => f.key === key)?.enabled === true) return "enabled";
  return plan.entitled ? "missing" : "inactive";
}

/** A menu entry the plan does not give: which feature it needs and why it is off (a plan that lacks it, a lapsed subscription, or an unreadable plan). */
export type NavLock = { feature: FeatureKey; access: Exclude<FeatureAccess, "enabled"> };

/**
 * The menu entries to mark with a lock, by href. Serializable, so the server layout can hand it to the sidebar and the palette. An entry
 * in `skip` (one the member may not open at all) is not listed: it is hidden instead.
 */
export function lockedNavItems(plan: PlanAnswer | null | undefined, skip: readonly string[] = []): Record<string, NavLock> {
  const locks: Record<string, NavLock> = {};
  for (const [href, feature] of Object.entries(NAV_FEATURE)) {
    if (skip.includes(href)) continue;
    const access = featureAccess(plan, feature);
    if (access !== "enabled") locks[href] = { feature, access };
  }
  return locks;
}

/** The three features that run a store. Without any of them the dashboard shows the getting-started overview instead of numbers. */
export const STORE_FEATURES = ["catalog_management", "order_management", "storefront_design"] as const satisfies readonly FeatureKey[];
export const hasStoreFeatures = (plan: PlanAnswer | null | undefined): boolean => STORE_FEATURES.some((k) => featureAccess(plan, k) === "enabled");

import type { FeatureAccess, FeatureKey } from "@/lib/billing/features";

/**
 * What to tell someone who opens a feature their plan does not include: what it is, what they get with it, and why it is closed. One short
 * pitch per feature, in plain words and with nothing invented (it describes what the feature really does). Used by the upgrade dialog, the
 * locked page and the getting-started overview, so all three always say the same thing.
 */
export type Pitch = { summary: string; bullets: string[] };

export const FEATURE_PITCH: Record<FeatureKey, Pitch> = {
  catalog_management: {
    summary: "Add the products you sell and keep them organised.",
    bullets: ["Products with pictures, options, prices and stock", "Categories and collections", "Inventory tracking and bulk product import"],
  },
  order_management: {
    summary: "Take orders and look after your customers.",
    bullets: ["Orders, fulfilment and shipments", "Customer records and order history", "Shipping rules, taxes and your sales overview"],
  },
  storefront_design: {
    summary: "Choose a theme and make your storefront your own.",
    bullets: ["A library of ready-made themes", "The visual theme editor and navigation", "Preview, publish and restore earlier versions"],
  },
  discount_codes: { summary: "Run offers with discount codes and automatic discounts.", bullets: ["Percentage and fixed discounts", "Usage limits and schedules"] },
  abandoned_cart_recovery: { summary: "Bring back shoppers who left items in their bag.", bullets: ["See abandoned carts", "Send recovery messages"] },
  marketing_campaigns: { summary: "Plan campaigns and measure how they do.", bullets: ["Create campaigns", "See their results"] },
  advanced_reports: { summary: "See how your store is really doing.", bullets: ["Sales and revenue reports", "Product and customer analytics"] },
  google_analytics: { summary: "Connect Google Analytics 4 to your storefront.", bullets: ["Traffic and conversion tracking"] },
  meta_pixel: { summary: "Connect a Meta Pixel to your storefront.", bullets: ["Ad conversion tracking"] },
  multiple_staff: { summary: "Invite your team to help run the store.", bullets: ["Staff accounts with their own access", "Choose what each person can do"] },
  shipping_integrations: { summary: "Connect your courier accounts.", bullets: ["Shiprocket, Delhivery and more", "Labels and tracking"] },
  online_payments: { summary: "Take payments online through your own Razorpay account.", bullets: ["Cards, UPI and wallets", "Refunds from your dashboard"] },
};

/** The sentence that says why the feature is closed. */
export function lockReason(access: Exclude<FeatureAccess, "enabled">, ctx: { isFree: boolean }): string {
  if (access === "unknown") return "We could not check what your plan includes. Reload the page, or try again in a moment.";
  if (access === "inactive") return "Your subscription is not active, so paid features are switched off. Your data is safe and comes back as soon as you renew.";
  return ctx.isFree ? "You are on the Free plan. This feature comes with a paid plan." : "This feature is not part of your current plan.";
}

/** Everything the upgrade dialog and the locked page show, worked out in one place so they stay in step. */
export function upgradeContent(feature: FeatureKey, label: string, access: Exclude<FeatureAccess, "enabled">, ctx: { isFree: boolean; isOwner: boolean }) {
  const pitch = FEATURE_PITCH[feature];
  const lapsed = access === "inactive";
  return {
    title: access === "unknown" ? `${label} is unavailable right now` : lapsed ? `Renew your plan to use ${label}` : `${label} is part of a paid plan`,
    summary: pitch.summary,
    bullets: pitch.bullets,
    reason: lockReason(access, ctx),
    /** Only the Owner can change the plan; everyone else is told who to ask. */
    cta: access === "unknown" ? null : ctx.isOwner ? (lapsed ? "Renew plan" : "View plans") : null,
    ownerNote: access === "unknown" || ctx.isOwner ? null : "Ask the store owner to upgrade the plan.",
  };
}

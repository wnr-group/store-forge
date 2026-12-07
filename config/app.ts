export const APP_NAME = "Kanova Store";

/** The plan a new customer starts on without paying. It is a plan like any other (Platform Admins can edit it); this is only its code. */
export const FREE_PLAN_CODE = "free";

/** Cookie holding the *preferred* tenant id. It is a hint only - never proof of access. */
export const ACTIVE_TENANT_COOKIE = "sf_active_tenant";
/** The store the dashboard works on when there are no store addresses (a single-host deployment). Only a preference: the API checks it. */
export const ACTIVE_STORE_COOKIE = "sf_active_store";

/** UI preference cookie: "1" when the desktop sidebar is collapsed. */
export const SIDEBAR_COOKIE = "sf_sidebar";

export const ROUTES = {
  home: "/",
  login: "/login",
  signup: "/signup",
  onboarding: "/onboarding",
  noWorkspace: "/no-workspace",
  /** Main site: sends a signed-in store owner to their own store host (see lib/tenant/open-store.ts). */
  openStore: "/auth/open-store",
  /** Store host: trades the one-time code from the main site for this host's own session. */
  handoff: "/auth/handoff",
  admin: "/admin",
  adminCompanies: "/admin/organizations",
  adminNewCompany: "/admin/organizations/new",
  adminAccount: "/admin/account",
  adminActivity: "/admin/activity",
  adminTeam: "/admin/team",
  adminUsage: "/admin/usage",
  adminSettings: "/admin/settings",
  adminPlans: "/admin/plans",
  adminEntitlements: "/admin/entitlements",
  adminLimits: "/admin/limits",
  adminBilling: "/admin/billing",
  adminInvoices: "/admin/billing/invoices",
  adminPayments: "/admin/billing/payments",
  adminBillingSettings: "/admin/billing/settings",
  adminMonitoring: "/admin/monitoring",
  dashboard: "/dashboard",
  products: "/dashboard/products",
  categories: "/dashboard/categories",
  collections: "/dashboard/collections",
  inventory: "/dashboard/inventory",
  customers: "/dashboard/customers",
  analytics: "/dashboard/analytics",
  team: "/dashboard/team",
  orders: "/dashboard/orders",
  payments: "/dashboard/payments",
  billing: "/dashboard/billing",
  transactions: "/dashboard/payments/transactions",
  refunds: "/dashboard/payments/refunds",
  shipping: "/dashboard/shipping",
  carriers: "/dashboard/shipping/carriers",
  zones: "/dashboard/shipping/zones",
  shippingMethods: "/dashboard/shipping/methods",
  shipments: "/dashboard/shipping/shipments",
  taxes: "/dashboard/taxes",
  integrations: "/dashboard/integrations",
  discounts: "/dashboard/marketing/discounts",
  campaigns: "/dashboard/marketing/campaigns",
  abandonedCarts: "/dashboard/marketing/abandoned-carts",
  analyticsSales: "/dashboard/analytics/sales",
  analyticsProducts: "/dashboard/analytics/products",
  analyticsCustomers: "/dashboard/analytics/customers",
  settings: "/dashboard/settings",
  stores: "/dashboard/stores",
  templates: "/dashboard/templates",
  themeEditor: "/dashboard/templates/editor",
  navigation: "/dashboard/navigation",
} as const;

/** Routes that require a signed-in user (enforced again server-side in the data layer). */
export const PROTECTED_PREFIXES = [ROUTES.dashboard, ROUTES.admin, ROUTES.noWorkspace, ROUTES.onboarding] as const;

/** Pages a signed-in user has no reason to see: sign in and create an account. (A signed-in visitor to /signup is sent on to /onboarding, see lib/supabase/middleware.ts.) */
export const GUEST_ONLY_ROUTES = [ROUTES.login, ROUTES.signup] as const;

/** Slugs that must never be claimed (they would collide with app routes / subdomains). Mirrors the DB function. */
export const RESERVED_SLUGS = [
  "www", "app", "api", "admin", "dashboard", "auth", "login", "register",
  "static", "assets", "cdn", "mail", "support", "help", "billing",
  "storeforge", "status", "blog", "docs",
] as const;

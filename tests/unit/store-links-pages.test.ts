import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The storefront links the dashboard pages hand to their components, per address the admin is on. The pages are called directly; the services
// they read are replaced, the host logic (lib/tenant/request + host) is the real one.
let hdrs: Record<string, string> = {};
vi.mock("next/headers", () => ({ headers: async () => new Headers(hdrs), cookies: async () => new Map() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/link", () => ({ default: () => null }));

const STORE = { id: "s1", slug: "prj-motors", name: "PRJ Motors", status: "active", currency: "INR", timezone: "Asia/Kolkata", products: [{ slug: "brake-pad" }] };
const ACTIVE = { role: "owner", tenant: { id: "t1", name: "PRJ", publicId: "6mehjr" } };
vi.mock("@/lib/tenant/context", () => ({
  requireWorkspace: async () => ({ user: { user_metadata: {} }, active: ACTIVE, store: STORE }),
  requireWorkspaceCan: async () => ({ active: ACTIVE }),
}));
vi.mock("@/lib/billing/features", () => ({ hasStoreFeatures: () => true }));
vi.mock("@/services/billing.service", () => ({ getMyEntitlements: async () => ({}) }));
vi.mock("@/lib/auth/permissions", () => ({ canManageStore: () => true, canViewOrders: () => false }));
vi.mock("@/components/billing/feature-gate", () => ({ loadPlanAccess: async () => ({ access: () => "enabled" }) }));
vi.mock("@/services/storefront.service", () => ({ getPublishedDesign: async () => null }));
vi.mock("@/services/analytics.service", () => ({ getAnalytics: async () => null }));
vi.mock("@/services/theme.service", () => ({
  getPreviewStoreData: async () => ({ store: STORE }),
  getReleases: async () => null,
  listTemplates: async () => [{ id: "p1", kind: "index", name: "Home", status: "active", isDefault: true }],
  getTemplate: async () => ({ id: "p1", kind: "index", name: "Home", revision: 1, document: {} }),
  getCurrentTheme: async () => ({ theme: null }),
}));
vi.mock("@/services/presentation.service", () => ({ loadProductPreview: async () => null }));
vi.mock("@/components/ui/button", () => ({ buttonVariants: () => "" }));
vi.mock("@/components/analytics/analytics-view", () => ({ AnalyticsView: () => null }));
vi.mock("@/components/shared/page-header", () => ({ PageHeader: () => null }));
vi.mock("@/components/shared/status-badge", () => ({ StatusBadge: () => null }));
vi.mock("@/components/ui/card", () => ({ Card: () => null, CardDescription: () => null, CardHeader: () => null, CardTitle: () => null }));
vi.mock("@/components/dashboard/getting-started", () => ({ GettingStarted: () => null }));
vi.mock("@/components/dashboard/live-store-card", () => ({ LiveStoreCard: () => null }));
vi.mock("@/components/themes/theme-store", () => ({ ThemeStore: () => null }));
vi.mock("@/components/themes/editor/editor-shell", () => ({ EditorShell: () => null }));
vi.mock("@/lib/themes/queries", () => ({ ThemeQueryProvider: () => null }));

/** Every element in a (shallow) tree, so a prop can be found without rendering. */
function elements(node: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) node.forEach((n) => elements(n, out));
  else if (node && typeof node === "object" && "props" in node) {
    out.push(node as ReactElement);
    elements((node as ReactElement<{ children?: ReactNode; description?: ReactNode; actions?: ReactNode }>).props.children, out);
    elements((node as ReactElement<{ description?: ReactNode }>).props.description, out);
  }
  return out;
}

beforeEach(() => {
  hdrs = {};
  vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "");
});

const onCustomDomain = () => (hdrs = { host: "myspares.in", "x-sf-store": "prj-motors" });
const onPlatform = () => (hdrs = { host: "app.vercel.app" });

describe("Overview storefront link", () => {
  it("custom domain: the link is / and the domain is shown, not the bare label", async () => {
    onCustomDomain();
    const { default: Page } = await import("@/app/(dashboard)/dashboard/page");
    const tree = await Page();
    const a = elements(tree).find((e) => e.type === "a") as ReactElement<{ href: string; children: ReactNode }>;
    expect(a.props.href).toBe("/");
    expect(a.props.children).toBe("myspares.in");
  });

  it("another custom domain works the same, dynamically", async () => {
    hdrs = { host: "www.electronics.com", "x-sf-store": "urban" };
    const { default: Page } = await import("@/app/(dashboard)/dashboard/page");
    const a = elements(await Page()).find((e) => e.type === "a") as ReactElement<{ href: string; children: ReactNode }>;
    expect(a.props.href).toBe("/");
    expect(a.props.children).toBe("www.electronics.com");
  });

  it("platform address with no root domain: unchanged /s/{slug}", async () => {
    onPlatform();
    const { default: Page } = await import("@/app/(dashboard)/dashboard/page");
    const a = elements(await Page()).find((e) => e.type === "a") as ReactElement<{ href: string }>;
    expect(a.props.href).toBe("/s/prj-motors");
  });

  it("generated store host: the generated URL, unchanged", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    hdrs = { host: "prj-motors-6mehjr.lvh.me:3000", "x-sf-store": "prj-motors" };
    const { default: Page } = await import("@/app/(dashboard)/dashboard/page");
    const a = elements(await Page()).find((e) => e.type === "a") as ReactElement<{ href: string }>;
    expect(a.props.href).toBe("http://prj-motors-6mehjr.lvh.me:3000");
  });
});

describe("Themes page storefront link", () => {
  it.each([
    ["custom domain", () => onCustomDomain(), "", "/", "myspares.in"],
    ["platform, no root domain", () => onPlatform(), "", "/s/prj-motors", "prj-motors-6mehjr"],
    ["generated host", () => (hdrs = { host: "prj-motors-6mehjr.lvh.me:3000", "x-sf-store": "prj-motors" }), "lvh.me:3000", "http://prj-motors-6mehjr.lvh.me:3000", "prj-motors-6mehjr.lvh.me:3000"],
  ])("%s", async (_n, setup, root, url, host) => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", root);
    setup();
    const { default: Page } = await import("@/app/(dashboard)/dashboard/templates/page");
    const store = elements(await Page()).find((e) => e.props && "storeUrl" in (e.props as object)) as ReactElement<{ storeUrl: string; storeHost: string }>;
    expect(store.props.storeUrl).toBe(url);
    expect(store.props.storeHost).toBe(host);
  });
});

describe("Theme editor preview and product links", () => {
  const init = async () => {
    const { default: Page } = await import("@/app/(dashboard)/dashboard/templates/editor/page");
    const shell = elements(await Page({ searchParams: Promise.resolve({}) })).find((e) => e.props && "init" in (e.props as object)) as ReactElement<{ init: { storeUrl: string; storeHost: string; storeBase: string } }>;
    return shell.props.init;
  };
  it("custom domain: preview link /, product paths at the root", async () => {
    onCustomDomain();
    expect(await init()).toMatchObject({ storeUrl: "/", storeHost: "myspares.in", storeBase: "" });
  });
  it("platform: /s/{slug} for both", async () => {
    onPlatform();
    expect(await init()).toMatchObject({ storeUrl: "/s/prj-motors", storeBase: "/s/prj-motors" });
  });
  it("generated host: generated URL, product paths at the root", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    hdrs = { host: "prj-motors-6mehjr.lvh.me:3000", "x-sf-store": "prj-motors" };
    expect(await init()).toMatchObject({ storeUrl: "http://prj-motors-6mehjr.lvh.me:3000", storeBase: "" });
  });
});

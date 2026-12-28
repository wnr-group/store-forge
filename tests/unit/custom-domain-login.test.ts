import { beforeEach, describe, expect, it, vi } from "vitest";

// Sign-in on a customer's OWN domain. Unlike store-host-login.test.ts, lib/tenant/request is NOT replaced here: whether the action treats the
// request as a store host is decided by the real code from the Host and the proxy's trusted header, which is the thing that matters.
const signIn = vi.fn();
const signOut = vi.fn(async () => {});
const getActiveTenant = vi.fn();
const getActiveStore = vi.fn();
let requestHeaders: Record<string, string> = {};
const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error("NEXT_REDIRECT"), { url });
});

vi.mock("next/headers", () => ({ headers: async () => new Headers(requestHeaders) }));
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));
vi.mock("@/services/auth.service", () => ({ signIn: (...a: unknown[]) => signIn(...a), signOut: () => signOut(), register: vi.fn(), changePassword: vi.fn() }));
vi.mock("@/lib/tenant/context", () => ({ getActiveTenant: () => getActiveTenant(), getActiveStore: () => getActiveStore() }));

const creds = { email: "a@b.co", password: "pw" };
const redirected = async (p: Promise<unknown>) => p.then(() => null, (e: { url?: string }) => e.url ?? null);
/** What the proxy leaves on a request to a verified custom domain: the Host the browser used and the store the domain resolved to. */
const onCustomDomain = (host: string, slug: string) => (requestHeaders = { host, "x-sf-store": slug });

beforeEach(() => {
  requestHeaders = {};
  signIn.mockReset();
  signOut.mockClear();
  getActiveTenant.mockReset();
  getActiveStore.mockReset();
  redirect.mockClear();
  vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", ""); // a deployment with no root domain: the custom domain is the only store address
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("loginAction on a generated store host and on the main site: unchanged, still a server-action redirect", () => {
  it("a store host (<store>.<root>) redirects as before", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    requestHeaders = { host: "urban-zqkod2.lvh.me:3000", "x-sf-store": "urban" };
    signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 1 });
    getActiveTenant.mockResolvedValue({ tenant: { id: "t1" } });
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await redirected(loginAction(creds))).toBe("/dashboard");
  });

  it("the platform host redirects as before", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
    requestHeaders = { host: "lvh.me:3000" };
    signIn.mockResolvedValue({ platformAdminLevel: "super_admin", membershipCount: 0 });
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await redirected(loginAction(creds))).toBe("/admin");
  });
});

describe("loginAction on a custom domain", () => {
  // redirect() inside a server action makes Next render the destination from the SERVER's own origin (action-handler.js, createRedirectRenderResult),
  // a request the proxy no longer sees as this domain, so the store header is lost and the dashboard is rendered for the wrong workspace. The action
  // therefore hands the path back and the form loads it as a normal page request, which goes through the proxy with the browser's own Host.
  it("lets a member of the domain's store in and hands back the dashboard path for a full page load, WITHOUT a server-action redirect", async () => {
    onCustomDomain("myspares.in", "prj-motors");
    signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 1 });
    getActiveTenant.mockResolvedValue({ tenant: { id: "t1" } });
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await loginAction(creds)).toEqual({ ok: true, data: { redirectTo: "/dashboard" } });
    expect(redirect).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("keeps a requested destination, only as a path on this domain", async () => {
    onCustomDomain("myspares.in", "prj-motors");
    signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 1 });
    getActiveTenant.mockResolvedValue({ tenant: { id: "t1" } });
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await loginAction(creds, "/dashboard/products?page=2")).toEqual({ ok: true, data: { redirectTo: "/dashboard/products?page=2" } });
    for (const evil of ["//evil.test/x", "https://evil.test", "/\\evil.test"]) {
      expect(await loginAction(creds, evil), evil).toEqual({ ok: true, data: { redirectTo: "/dashboard" } });
    }
  });

  it("asks the API who signed in, because a store host judges the account's kind", async () => {
    onCustomDomain("myspares.in", "prj-motors");
    signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 1 });
    getActiveTenant.mockResolvedValue({ tenant: { id: "t1" } });
    const { loginAction } = await import("@/app/(auth)/actions");
    await loginAction(creds, "/dashboard/products");
    expect(signIn).toHaveBeenCalledWith(creds, true);
  });

  it("refuses an owner of ANOTHER store: no workspace here, the session just made is ended, nothing is redirected", async () => {
    onCustomDomain("myspares.in", "prj-motors");
    signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 1 });
    getActiveTenant.mockResolvedValue(null); // the API matched none of their stores to this domain's slug
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await loginAction(creds)).toMatchObject({ ok: false, error: expect.stringContaining("do not belong to this workspace") });
    expect(signOut).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refuses a platform administrator, ends the session, and never sends them to /admin", async () => {
    onCustomDomain("myspares.in", "prj-motors");
    signIn.mockResolvedValue({ platformAdminLevel: "super_admin", membershipCount: 0 });
    getActiveTenant.mockResolvedValue(null);
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await loginAction(creds)).toMatchObject({ ok: false, error: expect.stringContaining("main site") });
    expect(signOut).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refuses an account that belongs to no store at all", async () => {
    onCustomDomain("shop.zeta.example", "zeta-home");
    signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 0 });
    getActiveTenant.mockResolvedValue(null);
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await loginAction(creds)).toMatchObject({ ok: false });
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("applies the same rule on every custom domain: the check does not depend on which domain it is", async () => {
    for (const [host, slug] of [["myspares.in", "prj-motors"], ["shop.zeta.example", "zeta-home"], ["www.electronics.com", "urban"]] as const) {
      signOut.mockClear();
      onCustomDomain(host, slug);
      signIn.mockResolvedValue({ platformAdminLevel: null, membershipCount: 1 });
      getActiveTenant.mockResolvedValue(null);
      const { loginAction } = await import("@/app/(auth)/actions");
      expect(await loginAction(creds), host).toMatchObject({ ok: false });
      expect(signOut, host).toHaveBeenCalledOnce();
    }
  });

  it("without the proxy's header the request is not a store host (the header, not the Host alone, is what marks a custom domain)", async () => {
    requestHeaders = { host: "myspares.in" };
    signIn.mockResolvedValue({ platformAdminLevel: "super_admin", membershipCount: 0 });
    const { loginAction } = await import("@/app/(auth)/actions");
    expect(await redirected(loginAction(creds))).toBe("/admin"); // today's behaviour for a request no proxy has classified: a normal redirect
    expect(getActiveTenant).not.toHaveBeenCalled();
  });
});

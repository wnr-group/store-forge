import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** apiRequest sends the request's selected store (a dashboard opened on a store's own host) as X-Store-Id, only for that store's organization. */

const ORG = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG = "22222222-2222-4222-8222-222222222222";
const STORE = "33333333-3333-4333-8333-333333333333";

const h = vi.hoisted(() => ({ active: null as [string, string] | null }));
vi.mock("@/lib/tenant/active-store", () => ({ activeStoreIdFor: (org: string | undefined) => (h.active && org === h.active[0] ? h.active[1] : null) }));

const jwt = `h.${Buffer.from(JSON.stringify({ exp: 4102444800, sub: "u1" })).toString("base64url")}.s`;
const sessionCookie = `base64-${Buffer.from(JSON.stringify({ access_token: jwt, refresh_token: "RT", expires_at: 4102444800 })).toString("base64url")}`;
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [{ name: "sb-proj-auth-token", value: sessionCookie }] }) }));

let sent: Headers[] = [];
beforeEach(() => {
  h.active = null;
  sent = [];
  process.env.API_BASE_URL = "http://api.test/api/v1";
  process.env.AUTH_BFF_SECRET = "s".repeat(40);
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push(new Headers(init.headers));
    return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("X-Store-Id", () => {
  it("is sent for the selected store's organization", async () => {
    const { apiRequest } = await import("@/lib/api/client");
    h.active = [ORG, STORE];
    await apiRequest("/templates", { organizationId: ORG });
    expect(sent[0].get("x-store-id")).toBe(STORE);
    expect(sent[0].get("x-organization-id")).toBe(ORG);
  });

  it("is never sent for another organization, without an organization, or when no store is selected", async () => {
    const { apiRequest } = await import("@/lib/api/client");
    h.active = [ORG, STORE];
    await apiRequest("/templates", { organizationId: OTHER_ORG });
    await apiRequest("/organizations");
    h.active = null;
    await apiRequest("/templates", { organizationId: ORG });
    expect(sent.map((s) => s.get("x-store-id"))).toEqual([null, null, null]);
  });
});

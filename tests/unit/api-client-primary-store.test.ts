import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** Off a store host with no remembered store (a server action on a single-host deployment), the primary store is named. */

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })) }),
}));
vi.mock("@/lib/tenant/request", () => ({ getRequestStoreSlug: async () => null }));

const jwt = `h.${Buffer.from(JSON.stringify({ exp: 4102444800, sub: "u1" })).toString("base64url")}.s`;
const sessionCookie = `base64-${Buffer.from(JSON.stringify({ access_token: jwt, refresh_token: "RT", expires_at: 4102444800 })).toString("base64url")}`;
const ORG = "11111111-1111-4111-8111-111111111111";
const STORE = "33333333-3333-4333-8333-333333333333";

let seen: { url?: string; headers: IncomingMessage["headers"] }[] = [];
let server: Server;

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push({ url: req.url, headers: req.headers });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, data: req.url?.startsWith("/api/v1/organizations/current") ? { store: { id: STORE } } : [] }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.API_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  process.env.AUTH_BFF_SECRET = "s".repeat(40);
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => {
  seen = [];
  jar.set("sb-proj-auth-token", sessionCookie);
});

describe("primary store fallback", () => {
  it("sends the organization's primary store as X-Store-Id when no store is remembered", async () => {
    const { apiRequest } = await import("@/lib/api/client");
    await apiRequest("/themes", { organizationId: ORG });
    const themes = seen.find((s) => s.url?.startsWith("/api/v1/themes"));
    expect(themes?.headers["x-store-id"]).toBe(STORE);
    expect(seen.find((s) => s.url?.startsWith("/api/v1/organizations/current"))?.headers["x-store-id"]).toBeUndefined();
  });
});

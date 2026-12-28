import { beforeEach, describe, expect, it, vi } from "vitest";

let host: string | null = null;
let storeHeader: string | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers({ ...(host ? { host } : {}), ...(storeHeader ? { "x-sf-store": storeHeader } : {}) }) }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "lvh.me:3000");
  storeHeader = null;
});

describe("isStoreHostRequest", () => {
  it.each([
    ["blue-door-cafe-ubwpi3.lvh.me:3000", true],
    ["lvh.me:3000", false], // the main site
    ["www.lvh.me:3000", false], // reserved label
    ["evil.com", false],
    [null, false],
  ])("%s -> %s", async (h, expected) => {
    host = h;
    const { isStoreHostRequest } = await import("@/lib/tenant/request");
    expect(await isStoreHostRequest()).toBe(expected);
  });
});

describe("isStoreHostRequest on a customer's own domain", () => {
  // The proxy sets the header only from the verified-domain lookup (and removes any copy the browser sent), so its presence means "this Host names a store".
  it.each([
    ["myspares.in", "prj-motors", true],
    ["shop.zeta.example", "zeta-home", true],
    ["myspares.in", null, false], // no trusted header: not a store host (and the platform never serves it as one)
    ["myspares.in", "Not A Label!", false], // anything that is not a valid store label is ignored
    ["myspares.in", "a--b", false],
    ["lvh.me:3000", null, false], // the main site stays the main site
  ])("%s with x-sf-store=%s -> %s", async (h, header, expected) => {
    host = h;
    storeHeader = header;
    const { isStoreHostRequest } = await import("@/lib/tenant/request");
    expect(await isStoreHostRequest()).toBe(expected);
  });

  it("works with no root domain configured (a single-host deployment with CUSTOM_DOMAINS)", async () => {
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "");
    host = "myspares.in";
    storeHeader = "prj-motors";
    const { isStoreHostRequest } = await import("@/lib/tenant/request");
    expect(await isStoreHostRequest()).toBe(true);
  });

  it.each([
    ["myspares.in", "prj-motors", true], // a customer's own domain
    ["urban-zqkod2.lvh.me:3000", "urban", false], // a generated store host is not a custom domain, even with the header
    ["lvh.me:3000", null, false],
    ["myspares.in", null, false],
  ])("isCustomDomainRequest: %s with x-sf-store=%s -> %s", async (h, header, expected) => {
    host = h;
    storeHeader = header;
    const { isCustomDomainRequest } = await import("@/lib/tenant/request");
    expect(await isCustomDomainRequest()).toBe(expected);
  });

  it("is still not the main site: isMainHostRequest stays false on a custom domain", async () => {
    host = "myspares.in";
    storeHeader = "prj-motors";
    const { isMainHostRequest } = await import("@/lib/tenant/request");
    expect(await isMainHostRequest()).toBe(false);
  });
});

describe("isMainHostRequest", () => {
  it.each([
    ["lvh.me:3000", true],
    ["LVH.ME:3000", true],
    ["blue-door-cafe-ubwpi3.lvh.me:3000", false],
    ["localhost:3000", false], // a server action's internal render
    [null, false],
  ])("%s -> %s", async (h, expected) => {
    host = h;
    const { isMainHostRequest } = await import("@/lib/tenant/request");
    expect(await isMainHostRequest()).toBe(expected);
  });
});

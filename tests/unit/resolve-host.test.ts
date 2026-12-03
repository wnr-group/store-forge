import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveStoreHost, type HostLookup, type StoreLookup } from "@/lib/tenant/resolve-host";

// What the API knows: store slug -> tenant public id. A stored address (stores.subdomain) is `${slug}-${publicId}`.
const directory: Record<string, string> = { "urban-nest": "zqkod2", "mart-com": "mk9x2t", "acme-store": "k9m2x1", acme: "store" };
const bySubdomain = vi.fn<HostLookup>(async (label) => {
  const slug = Object.keys(directory).find((s) => `${s}-${directory[s]}` === label);
  return slug ? { slug, publicId: directory[slug] } : null;
});
const bySlug = vi.fn<StoreLookup>(async (slug) => directory[slug] ?? null);
const lookups = { bySubdomain, bySlug };

describe("resolveStoreHost", () => {
  it("resolves a stored address as the API reports it, without splitting the label", async () => {
    expect(await resolveStoreHost("urban-nest-zqkod2", lookups)).toEqual({ slug: "urban-nest", publicId: "zqkod2" });
    expect(await resolveStoreHost("mart-com-mk9x2t", lookups)).toEqual({ slug: "mart-com", publicId: "mk9x2t" });
    expect(bySubdomain).toHaveBeenCalledWith("urban-nest-zqkod2"); // the whole label, never a rebuilt one
  });

  it("never resolves another tenant's store from a mismatched or invented public id", async () => {
    expect(await resolveStoreHost("urban-nest-mk9x2t", lookups)).toBeNull(); // mart-com's id on urban-nest
    expect(await resolveStoreHost("urban-nest-zzzzzz", lookups)).toBeNull();
    expect(await resolveStoreHost("ghost-zqkod2", lookups)).toBeNull();
  });

  it("falls back to the older format: the whole label is the store slug, and the stored public id is reported", async () => {
    expect(await resolveStoreHost("urban-nest", lookups)).toEqual({ slug: "urban-nest", publicId: "zqkod2" });
    expect(await resolveStoreHost("acme-store", lookups)).toEqual({ slug: "acme", publicId: "store" }); // a confirmed stored address wins over the ambiguous reading
    expect(await resolveStoreHost("acme-store-k9m2x1", lookups)).toEqual({ slug: "acme-store", publicId: "k9m2x1" });
  });

  it("lets an API failure surface instead of being read as 'no such store'", async () => {
    const down = async () => Promise.reject(new Error("down"));
    await expect(resolveStoreHost("urban-nest-zqkod2", { bySubdomain: down, bySlug })).rejects.toThrow("down");
    await expect(resolveStoreHost("unknown-label", { bySubdomain: async () => null, bySlug: down })).rejects.toThrow("down");
  });
});

describe("custom domains and the redirect target", () => {
  it("resolves a custom domain to the store the API names, never to one the label would suggest", async () => {
    const { resolveCustomDomain } = await import("@/lib/tenant/resolve-host");
    const lookup = vi.fn<HostLookup>(async (domain) => (domain === "www.electronics.com" ? { slug: "urban-nest", publicId: "zqkod2" } : null));
    expect(await resolveCustomDomain("www.electronics.com", lookup)).toEqual({ slug: "urban-nest", publicId: "zqkod2" });
    expect(await resolveCustomDomain("urban-nest-zqkod2.example.org", lookup)).toBeNull();
    expect(lookup).toHaveBeenCalledWith("www.electronics.com");
  });

  it("lets an API failure surface for a custom domain too", async () => {
    const { resolveCustomDomain } = await import("@/lib/tenant/resolve-host");
    await expect(resolveCustomDomain("www.electronics.com", async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
  });

  describe("reading the API's answers", () => {
    const answer = (data: unknown) => vi.fn(async () => new Response(JSON.stringify({ success: true, data }), { status: 200 }));
    beforeEach(async () => {
      vi.stubEnv("API_BASE_URL", "http://api.test/api/v1");
      vi.stubEnv("AUTH_BFF_SECRET", "s".repeat(40));
      (await import("@/lib/tenant/resolve-host")).clearStoreHostCache();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("reads the redirect domain of a generated address, and ignores anything that is not a plain domain name", async () => {
      const { lookupStoreBySubdomain, clearStoreHostCache } = await import("@/lib/tenant/resolve-host");
      vi.stubGlobal("fetch", answer({ slug: "urban-nest", publicId: "zqkod2", redirectDomain: "www.electronics.com" }));
      expect(await lookupStoreBySubdomain("urban-nest-zqkod2")).toEqual({ slug: "urban-nest", publicId: "zqkod2", redirectDomain: "www.electronics.com" });
      for (const bad of ["evil.test/phish", "//evil.test", "javascript:alert(1)", "", null, 42]) {
        clearStoreHostCache();
        vi.stubGlobal("fetch", answer({ slug: "urban-nest", publicId: "zqkod2", redirectDomain: bad }));
        expect((await lookupStoreBySubdomain("urban-nest-zqkod2"))?.redirectDomain, String(bad)).toBeNull();
      }
    });

    it("asks the domains endpoint for a custom domain and reads only slug and public id from it", async () => {
      const { lookupStoreByDomain } = await import("@/lib/tenant/resolve-host");
      const fetched = answer({ slug: "urban-nest", publicId: "zqkod2", redirectDomain: "www.other.com" });
      vi.stubGlobal("fetch", fetched);
      expect(await lookupStoreByDomain("www.electronics.com")).toEqual({ slug: "urban-nest", publicId: "zqkod2" });
      expect(String((fetched.mock.calls[0] as unknown[])[0])).toBe("http://api.test/api/v1/public/domains/www.electronics.com");
    });

    it("treats a malformed answer as not found", async () => {
      const { lookupStoreByDomain } = await import("@/lib/tenant/resolve-host");
      vi.stubGlobal("fetch", answer({ slug: "Not A Slug", publicId: "zqkod2" }));
      expect(await lookupStoreByDomain("www.electronics.com")).toBeNull();
    });
  });
});

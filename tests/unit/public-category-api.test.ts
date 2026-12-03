import { beforeEach, describe, expect, it, vi } from "vitest";

/** The two public category calls: anonymous, encoded, and cached under the tag of the store they are for (never another's). */

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiRequest: (...a: unknown[]) => apiRequest(...a) };
});
vi.mock("@/lib/tenant/context", () => ({ getActiveStore: async () => null }));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

beforeEach(() => {
  apiRequest.mockReset();
  apiRequest.mockResolvedValue({ data: [] });
});

describe("public category endpoints", () => {
  it("reads the tree of the named store, anonymously, under that store's cache tag", async () => {
    const { getPublicCategoriesApi } = await import("@/lib/api/endpoints/public-api");
    await getPublicCategoriesApi("store-a");
    await getPublicCategoriesApi("store-b");
    expect(apiRequest.mock.calls[0][0]).toBe("/public/storefronts/store-a/categories");
    expect(apiRequest.mock.calls[0][1]).toMatchObject({ anonymous: true, cache: { tags: ["storefront:store-a"] } });
    expect(apiRequest.mock.calls[1][1]).toMatchObject({ cache: { tags: ["storefront:store-b"] } });
  });

  it("reads one category with both slugs encoded, under the store's cache tag", async () => {
    apiRequest.mockResolvedValue({ data: { store: {}, category: null, products: [] } });
    const { getPublicCategoryApi } = await import("@/lib/api/endpoints/public-api");
    await getPublicCategoryApi("store-a", "a/b c");
    expect(apiRequest).toHaveBeenCalledWith("/public/storefronts/store-a/categories/a%2Fb%20c", expect.objectContaining({ anonymous: true, cache: expect.objectContaining({ tags: ["storefront:store-a"] }) }));
  });
});

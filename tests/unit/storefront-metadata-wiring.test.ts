import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * How the storefront layout and home page hand the store's favicon and SEO text to Next.js metadata, and how the favicon service
 * reads the published theme. The services are mocked; the pure helpers behind them are covered in storefront-seo.test.ts.
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUPABASE = "https://abc.supabase.co";

const getPublicLayoutApi = vi.fn();
vi.mock("@/lib/api/endpoints/public-api", () => ({ getPublicLayoutApi: (...a: unknown[]) => getPublicLayoutApi(...a) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const layoutWith = (favicon: unknown) => ({ source: "assigned", template: null, groups: {}, theme: { schemaVersion: 1, settings: { brand: { favicon } } } });

describe("getStorefrontFavicon", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock("@/services/storefront.service");
  });

  it("reads the store's published theme by its slug and returns the favicon URL", async () => {
    getPublicLayoutApi.mockResolvedValue(layoutWith({ path: `${TENANT}/store/favicon.png` }));
    const { getStorefrontFavicon } = await import("@/services/storefront.service");
    await expect(getStorefrontFavicon("acme")).resolves.toBe(`${SUPABASE}/storage/v1/object/public/products/${TENANT}/store/favicon.png`);
    expect(getPublicLayoutApi).toHaveBeenCalledWith("acme", "index");
  });

  it("is null for a store whose theme has no favicon, or no published theme", async () => {
    const { getStorefrontFavicon } = await import("@/services/storefront.service");
    getPublicLayoutApi.mockResolvedValueOnce(layoutWith(null));
    await expect(getStorefrontFavicon("no-icon")).resolves.toBeNull();
    getPublicLayoutApi.mockResolvedValueOnce({ source: null, template: null, groups: {}, theme: null });
    await expect(getStorefrontFavicon("no-theme")).resolves.toBeNull();
  });

  it("is null, not an error, when the API fails: a broken lookup must never take the page down", async () => {
    getPublicLayoutApi.mockRejectedValue(new Error("API unavailable"));
    const { getStorefrontFavicon } = await import("@/services/storefront.service");
    await expect(getStorefrontFavicon("down")).resolves.toBeNull();
  });

  it("is null for a favicon that is not a store image (wrong folder, traversal, wrong type)", async () => {
    const { getStorefrontFavicon } = await import("@/services/storefront.service");
    for (const [i, path] of [`${TENANT}/collections/a.png`, `${TENANT}/store/../a.png`, `${TENANT}/store/a.svg`].entries()) {
      getPublicLayoutApi.mockResolvedValueOnce(layoutWith({ path }));
      await expect(getStorefrontFavicon(`bad-${i}`)).resolves.toBeNull();
    }
  });

  it("gives each store its own icon: two slugs, two themes, two results", async () => {
    const other = "22222222-2222-4222-8222-222222222222";
    getPublicLayoutApi.mockImplementation(async (slug: string) => layoutWith(slug === "alpha" ? { path: `${TENANT}/store/a.png` } : { path: `${other}/store/b.png` }));
    const { getStorefrontFavicon } = await import("@/services/storefront.service");
    expect(await getStorefrontFavicon("alpha")).toContain(`/${TENANT}/store/a.png`);
    expect(await getStorefrontFavicon("beta")).toContain(`/${other}/store/b.png`);
  });
});

describe("storefront layout metadata (the tab icon)", () => {
  const getStorefrontFavicon = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("@/services/storefront.service", () => ({ getStorefrontFavicon: (...a: unknown[]) => getStorefrontFavicon(...a), getPublishedTheme: async () => null, getPublicStorefront: async () => null }));
    vi.doMock("@/services/integrations.service", () => ({ getTrackingConfig: async () => null }));
    vi.doMock("@/components/storefront/tracking/consent-banner", () => ({ ConsentBanner: () => null }));
    vi.doMock("@/components/storefront/tracking/tracking-provider", () => ({ TrackingProvider: () => null }));
  });

  it("adds the store's favicon for its own slug", async () => {
    getStorefrontFavicon.mockResolvedValue(`${SUPABASE}/storage/v1/object/public/products/${TENANT}/store/favicon.png`);
    const { generateMetadata } = await import("@/app/s/[slug]/layout");
    const m = await generateMetadata({ params: Promise.resolve({ slug: "acme" }) });
    expect(getStorefrontFavicon).toHaveBeenCalledWith("acme");
    expect(m.icons).toMatchObject({ icon: [{ url: expect.stringContaining(`${TENANT}/store/favicon.png`) }] });
  });

  it("adds no icon for a store without a favicon, so the platform icons stay", async () => {
    getStorefrontFavicon.mockResolvedValue(null);
    const { generateMetadata } = await import("@/app/s/[slug]/layout");
    // This store lookup finds nothing, so the only thing said is the title, without the platform's name and not doubled.
    expect(await generateMetadata({ params: Promise.resolve({ slug: "acme" }) })).toEqual({ title: { absolute: "Store not found", template: "%s" } });
  });

  it("does not even look up a slug that is not lower case", async () => {
    getStorefrontFavicon.mockClear();
    const { generateMetadata } = await import("@/app/s/[slug]/layout");
    expect(await generateMetadata({ params: Promise.resolve({ slug: "Acme" }) })).toEqual({});
    expect(getStorefrontFavicon).not.toHaveBeenCalled();
  });
});

describe("storefront home page metadata", () => {
  const getPublicStorefront = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("@/services/storefront.service", () => ({ getPublicStorefront: (...a: unknown[]) => getPublicStorefront(...a), getPublishedDesign: async () => null, getPublishedTheme: async () => null }));
    vi.doMock("@/components/storefront/published-view", () => ({ PublishedView: () => null }));
    vi.doMock("@/components/storefront/templates", () => ({ TemplateView: () => null }));
  });

  const store = { name: "Acme Candles", slug: "acme", description: "Hand-poured soy candles.", logo_path: null, currency: "INR", products: [] };
  const metadata = async (slug: string) => {
    const { generateMetadata } = await import("@/app/s/[slug]/page");
    return generateMetadata({ params: Promise.resolve({ slug }) });
  };

  it("uses the custom SEO title and description, with Open Graph and Twitter", async () => {
    getPublicStorefront.mockResolvedValue({ ...store, meta_title: "Acme | Handmade candles", meta_description: "Poured by hand." });
    const m = await metadata("acme");
    expect(getPublicStorefront).toHaveBeenCalledWith("acme");
    expect(m.title).toEqual({ absolute: "Acme | Handmade candles" });
    expect(m.description).toBe("Poured by hand.");
    expect(m.openGraph).toMatchObject({ title: "Acme | Handmade candles", description: "Poured by hand." });
    expect(m.twitter).toMatchObject({ title: "Acme | Handmade candles", description: "Poured by hand." });
  });

  it("falls back to the store name and description", async () => {
    getPublicStorefront.mockResolvedValue({ ...store, meta_title: null, meta_description: null });
    const m = await metadata("acme");
    expect(m.title).toEqual({ absolute: "Acme Candles" });
    expect(m.description).toBe("Hand-poured soy candles.");
  });

  it("works with an API that does not send the SEO fields yet", async () => {
    getPublicStorefront.mockResolvedValue(store);
    const m = await metadata("acme");
    expect(m.title).toEqual({ absolute: "Acme Candles" });
    expect(m.description).toBe("Hand-poured soy candles.");
  });

  it("says 'Store not found' for an unknown store or a slug that is not lower case", async () => {
    getPublicStorefront.mockResolvedValue(null);
    expect(await metadata("ghost")).toEqual({ title: { absolute: "Store not found" } });
    expect(await metadata("Acme")).toEqual({ title: { absolute: "Store not found" } });
  });
});

describe("published brand settings in storefront metadata", () => {
  const theme = vi.fn();
  const getPublicStorefront = vi.fn();
  const store = { name: "Acme", slug: "acme", description: "Candles.", logo_path: null, currency: "INR", products: [] };
  const SHARE = `${TENANT}/store/share.jpg`;
  const brand = (values: Record<string, unknown>) => ({ schemaVersion: 1, settings: { brand: values } });
  const url = (path: string) => `${SUPABASE}/storage/v1/object/public/products/${path}`;
  const frame = { layout: { theme: null as unknown, groups: {} }, collections: [] };
  const product = vi.fn();
  const collection = vi.fn();
  const category = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock("@/services/storefront.service");
    vi.doMock("@/services/storefront.service", () => ({
      getPublishedTheme: (...a: unknown[]) => theme(...a),
      getStorefrontFavicon: async () => null,
      getPublicStorefront: (...a: unknown[]) => getPublicStorefront(...a),
      getPublishedDesign: async () => null,
      getPublishedFrame: async () => ({ ...frame, layout: { theme: await theme("acme"), groups: {} } }),
      getPublishedProductPage: (...a: unknown[]) => product(...a),
      getPublishedCollectionPage: (...a: unknown[]) => collection(...a),
      getCategoryPage: (...a: unknown[]) => category(...a),
      getCategoryIndexPage: async () => ({ store, frame }),
    }));
    vi.doMock("@/services/integrations.service", () => ({ getTrackingConfig: async () => null }));
    vi.doMock("@/components/storefront/tracking/consent-banner", () => ({ ConsentBanner: () => null }));
    vi.doMock("@/components/storefront/tracking/tracking-provider", () => ({ TrackingProvider: () => null }));
    vi.doMock("@/components/storefront/published-view", () => ({ PublishedView: () => null }));
    vi.doMock("@/components/storefront/templates", () => ({ TemplateView: () => null }));
    getPublicStorefront.mockResolvedValue(store);
    theme.mockResolvedValue(brand({ shareImage: { path: SHARE } }));
  });

  const layout = async () => (await import("@/app/s/[slug]/layout")).generateMetadata({ params: Promise.resolve({ slug: "acme" }) });
  const images = (m: { openGraph?: unknown }) => (m.openGraph as { images?: { url: string }[] } | undefined)?.images;

  it("asks search engines to stay away only when the published value is exactly false", async () => {
    theme.mockResolvedValueOnce(brand({ allowSearchIndexing: false }));
    expect((await layout()).robots).toEqual({ index: false });
    for (const value of [true, undefined, null, "false", 0, ""]) {
      theme.mockResolvedValueOnce(brand({ allowSearchIndexing: value }));
      expect((await layout()).robots).toBeUndefined();
    }
    theme.mockResolvedValueOnce(null);
    expect((await layout()).robots).toBeUndefined();
  });

  it("gives every page the store name, description and sharing image by default", async () => {
    const m = await layout();
    expect(m.openGraph).toEqual({ title: "Acme", siteName: "Acme", type: "website", images: [{ url: url(SHARE) }] });
    expect(m.description).toBe("Candles.");
  });

  it("does not break when the store cannot be read, and drops the platform description for a store without one", async () => {
    getPublicStorefront.mockRejectedValueOnce(new Error("down"));
    const m = await layout();
    expect(m.openGraph).toBeUndefined();
    expect("description" in m).toBe(false);
    getPublicStorefront.mockResolvedValueOnce({ ...store, description: null });
    expect((await layout()).description).toBeNull();
  });

  it("home page shows the sharing image with a large card", async () => {
    const { generateMetadata } = await import("@/app/s/[slug]/page");
    const m = await generateMetadata({ params: Promise.resolve({ slug: "acme" }) });
    expect(images(m)).toEqual([{ url: url(SHARE) }]);
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
  });

  const resourcePages = [
    ["product", product, async () => (await import("@/app/s/[slug]/products/[productSlug]/page")).generateMetadata({ params: Promise.resolve({ slug: "acme", productSlug: "x" }) })],
    ["collection", collection, async () => (await import("@/app/s/[slug]/collections/[collectionSlug]/page")).generateMetadata({ params: Promise.resolve({ slug: "acme", collectionSlug: "x" }) })],
    ["category", category, async () => (await import("@/app/s/[slug]/categories/[categorySlug]/page")).generateMetadata({ params: Promise.resolve({ slug: "acme", categorySlug: "x" }) })],
  ] as const;

  for (const [kind, service, metadata] of resourcePages) {
    it(`${kind} page: its own picture first, then the sharing image, then no image at all`, async () => {
      const own = `${TENANT}/p1/photo.webp`;
      const page = (image_path: string | null) => ({ store, frame, resource: { name: "Thing", description: null, short_description: null, image_path } });
      service.mockResolvedValue(page(own));
      const withOwn = await metadata();
      expect(images(withOwn)).toEqual([{ url: url(own) }]);
      expect(withOwn.openGraph).toMatchObject({ title: "Thing | Acme", siteName: "Acme", description: "Candles." });
      // The browser title names the page only; the store layout adds the store's name.
      expect(withOwn.title).toBe("Thing");

      service.mockResolvedValue(page(null));
      expect(images(await metadata())).toEqual([{ url: url(SHARE) }]);

      theme.mockResolvedValue(null);
      expect("images" in ((await metadata()).openGraph as object)).toBe(false);
    });
  }

  it("list and designed pages carry their own title, without the platform name, and the sharing image", async () => {
    theme.mockResolvedValue({ schemaVersion: 1, settings: { brand: { shareImage: { path: SHARE } }, pages: { about: { schemaVersion: 1, sections: {}, order: [] } } } });
    const params = { params: Promise.resolve({ slug: "acme" }) };
    const found = [
      await (await import("@/app/s/[slug]/products/page")).generateMetadata(params),
      await (await import("@/app/s/[slug]/collections/page")).generateMetadata(params),
      await (await import("@/app/s/[slug]/categories/page")).generateMetadata(params),
      await (await import("@/app/s/[slug]/[pageSlug]/page")).generateMetadata({ params: Promise.resolve({ slug: "acme", pageSlug: "about" }) }),
    ];
    expect(found.map((m) => (m.openGraph as { title: string }).title)).toEqual(["All products | Acme", "Collections | Acme", "Categories | Acme", "About | Acme"]);
    for (const m of found) expect(images(m)).toEqual([{ url: url(SHARE) }]);
    expect(found.map((m) => m.title)).toEqual(["All products", "Collections", "Categories", "About"]);
  });

  it("the store layout names the store, in place of the platform's title template", async () => {
    expect((await layout()).title).toEqual({ absolute: "Acme", template: "%s | Acme" });
  });

  it("says nothing about the title when the store cannot be read", async () => {
    getPublicStorefront.mockRejectedValueOnce(new Error("down"));
    expect("title" in (await layout())).toBe(false);
  });
});

describe("getPublishedTheme", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock("@/services/storefront.service");
  });

  it("reads only the published layout of the named store, and is null when it cannot be read", async () => {
    const published = { schemaVersion: 1, settings: { brand: { allowSearchIndexing: false } } };
    getPublicLayoutApi.mockResolvedValueOnce({ source: null, template: null, groups: {}, theme: published });
    const { getPublishedTheme } = await import("@/services/storefront.service");
    await expect(getPublishedTheme("acme")).resolves.toEqual(published);
    expect(getPublicLayoutApi).toHaveBeenCalledWith("acme", "index");
    getPublicLayoutApi.mockRejectedValueOnce(new Error("API unavailable"));
    await expect(getPublishedTheme("down")).resolves.toBeNull();
  });
});

import type { Metadata } from "next";
import { ConsentBanner } from "@/components/storefront/tracking/consent-banner";
import { TrackingProvider } from "@/components/storefront/tracking/tracking-provider";
import { faviconMetadata, robotsMetadata, shareImageFromTheme, shareMetadata, storeTitle } from "@/lib/storefront/seo";
import { getTrackingConfig } from "@/services/integrations.service";
import { getPublicStorefront, getPublishedTheme, getStorefrontFavicon } from "@/services/storefront.service";

type LayoutParams = { params: Promise<{ slug: string }> };

/**
 * What every page of a store inherits, all from its PUBLISHED theme and public details:
 * - titles that name the store, not the platform (see `storeTitle`). An unknown store is just "Store not found". If the store
 *   cannot be read, nothing is said about the title.
 * - the tab icon (Studio > Brand). A store without one adds nothing, so the platform icons of the root layout stay.
 * - `noindex`, only when the merchant switched search engines off. No page sets `robots.index: true`, so this reaches all of them.
 * - the default link preview (store name and sharing picture) and the store's own description in place of the platform's.
 *   A page with its own title or picture replaces the whole Open Graph block (see lib/storefront/seo.ts).
 * The slug selects the one theme and the API returns only that store's published data; image folders were checked against the
 * store's own tenant when the theme was saved (this page cannot re-check it: the public response has no tenant id).
 */
export async function generateMetadata({ params }: LayoutParams): Promise<Metadata> {
  const { slug } = await params;
  if (!slug || slug !== slug.toLowerCase()) return {};
  const [favicon, theme, store] = await Promise.all([getStorefrontFavicon(slug), getPublishedTheme(slug), getPublicStorefront(slug).catch(() => undefined)]);
  return {
    ...(store === null ? { title: { absolute: "Store not found", template: "%s" } } : store ? { title: storeTitle(store.name) } : {}),
    ...faviconMetadata(favicon),
    ...robotsMetadata(theme),
    ...(store ? { description: store.description?.trim() || null, ...shareMetadata({ title: store.name, siteName: store.name, image: shareImageFromTheme(theme) }) } : {}),
  };
}

/**
 * Wraps every page of a store with its analytics settings. The settings come from the StoreForge API for THIS store only (cached
 * under the store's own tag, so a change in the dashboard shows on the next page) and describe what MAY be loaded: nothing is
 * loaded until the shopper agrees, and a store without analytics gets no banner and loads nothing. If the settings cannot be
 * read the store simply has no tracking; the page is not affected.
 */
export default async function StorefrontLayout({ children, params }: LayoutParams & { children: React.ReactNode }) {
  const { slug } = await params;
  const config = slug && slug === slug.toLowerCase() ? await getTrackingConfig(slug) : null;
  return (
    <TrackingProvider slug={slug} config={config}>
      {children}
      <ConsentBanner />
    </TrackingProvider>
  );
}

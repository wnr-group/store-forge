import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { defaultPageDocument, PAGE_LABELS, storedPageDocument, type PageKey } from "@/lib/storefront/pages";
import { shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import { getPublicStorefront, getPublishedFrame } from "@/services/storefront.service";

/**
 * The theme's designed About or Contact page at the root of the store's address, shared by the content page route and by
 * static routes that give way to a page of the same name (/categories while category navigation is off). A theme that has
 * not designed the page, and any other address, is the storefront's "not found".
 */

const DESIGNED: readonly PageKey[] = ["about", "contact"];

/** The theme's saved About or Contact design, when `pageSlug` is one of them and the theme has it. */
async function designedPage(slug: string, pageSlug: string) {
  const key = DESIGNED.find((k) => k === pageSlug);
  if (!key) return null;
  const frame = await getPublishedFrame(slug);
  return frame && storedPageDocument(frame.layout.theme, key) ? { key, frame } : null;
}

export async function contentPageMetadata(slug: string, pageSlug: string): Promise<Metadata> {
  const designed = await designedPage(slug, pageSlug);
  const store = designed ? await getPublicStorefront(slug) : null;
  if (!designed || !store) return { title: "Page not found" };
  const title = PAGE_LABELS[designed.key].replace(" page", "");
  return { title, ...shareMetadata({ title: `${title} | ${store.name}`, description: store.description, siteName: store.name, image: shareImageFromTheme(designed.frame.layout.theme) }) };
}

export async function ContentPageView({ slug, pageSlug }: { slug: string; pageSlug: string }) {
  const [designed, store] = await Promise.all([designedPage(slug, pageSlug), getPublicStorefront(slug)]);
  if (!store || !designed) notFound();
  return <PublishedView store={store} frame={designed.frame} basePath={await getStorefrontBasePath(slug)} document={defaultPageDocument(designed.key)} page={designed.key} />;
}

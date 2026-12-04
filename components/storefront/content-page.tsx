import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { pageDocument } from "@/lib/storefront/documents";
import { defaultPageDocument, PAGE_LABELS, storedPageDocument, withPageContent, type PageKey } from "@/lib/storefront/pages";
import { getPublicContentPage, getPublicStorefront, getPublishedFrame } from "@/services/storefront.service";

/**
 * A published content page (About, Contact...) at the root of the store's address, shared by the content page route and by
 * static routes that give way to a content page of the same name (/categories while category navigation is off). A page
 * written under Pages wins over a theme's designed About or Contact; when the store wrote none, the theme's designed page is
 * shown, if it has one. Anything else is the storefront's "not found".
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
  const data = await getPublicContentPage(slug, pageSlug);
  if (data) return { title: `${data.page.title} | ${data.store.name}` };
  const designed = await designedPage(slug, pageSlug);
  const store = designed ? await getPublicStorefront(slug) : null;
  return designed && store ? { title: `${PAGE_LABELS[designed.key].replace(" page", "")} | ${store.name}` } : { title: "Page not found" };
}

export async function ContentPageView({ slug, pageSlug }: { slug: string; pageSlug: string }) {
  const [data, store] = await Promise.all([getPublicContentPage(slug, pageSlug), getPublicStorefront(slug)]);
  if (!store) notFound();
  if (!data) {
    const designed = await designedPage(slug, pageSlug);
    if (!designed) notFound();
    return <PublishedView store={store} frame={designed.frame} basePath={await getStorefrontBasePath(slug)} document={defaultPageDocument(designed.key)} page={designed.key} />;
  }
  const frame = await getPublishedFrame(slug);
  return <PublishedView store={store} frame={frame} basePath={await getStorefrontBasePath(slug)} document={pageDocument(data.page.title, data.page.body)} page="content" adapt={(layout) => withPageContent(layout, data.page)} />;
}

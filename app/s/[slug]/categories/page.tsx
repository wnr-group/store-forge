import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPageView, contentPageMetadata } from "@/components/storefront/content-page";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { CATEGORY_LABELS } from "@/components/storefront/engine/sections/category-browser";
import { categoriesDocument } from "@/lib/storefront/documents";
import { shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import { getCategoryIndexPage, getPublishedTheme } from "@/services/storefront.service";

/**
 * The store's category index: its top-level categories, each leading down its own branch. Only for a store that switched category
 * navigation on in its published theme. For every other store this address is what it was before: a content page the store wrote
 * at /categories, or "not found".
 */

/** The content page this static route would otherwise hide. */
const PAGE_SLUG = "categories";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const page = await getCategoryIndexPage(slug);
  if (!page) return contentPageMetadata(slug, PAGE_SLUG);
  const title = CATEGORY_LABELS.index;
  return { title, ...shareMetadata({ title: `${title} | ${page.store.name}`, description: page.store.description, siteName: page.store.name, image: shareImageFromTheme(await getPublishedTheme(slug)) }) };
}

export default async function CategoriesPage({ params }: Params) {
  const { slug } = await params;
  if (slug !== slug.toLowerCase()) notFound();
  const page = await getCategoryIndexPage(slug);
  if (!page) return <ContentPageView slug={slug} pageSlug={PAGE_SLUG} />;
  return <PublishedView store={page.store} frame={page.frame} basePath={await getStorefrontBasePath(slug)} document={categoriesDocument()} resource={page.resource} />;
}

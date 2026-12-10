import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { getPublicCollectionsApi } from "@/lib/api/endpoints/public-api";
import { collectionsDocument } from "@/lib/storefront/documents";
import { shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import { getPublicStorefront, getPublishedFrame, getPublishedTheme } from "@/services/storefront.service";

/** Every active collection of the store. */

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const store = await getPublicStorefront(slug);
  if (!store) return { title: "Store not found" };
  const title = "Collections";
  return { title, ...shareMetadata({ title: `${title} | ${store.name}`, description: store.description, siteName: store.name, image: shareImageFromTheme(await getPublishedTheme(slug)) }) };
}

export default async function CollectionsPage({ params }: Params) {
  const { slug } = await params;
  if (slug !== slug.toLowerCase()) notFound();
  const store = await getPublicStorefront(slug);
  if (!store) notFound();
  const frame = (await getPublishedFrame(slug)) ?? { layout: { theme: null, groups: {} }, collections: [] };
  // Collections come straight from the API so the page also works before a design is published.
  const collections = await getPublicCollectionsApi(slug).catch(() => frame.collections);
  return <PublishedView store={store} frame={{ ...frame, collections }} basePath={await getStorefrontBasePath(slug)} document={collectionsDocument()} page="collections" />;
}

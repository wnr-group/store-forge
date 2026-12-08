import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { catalogImageUrl, shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import type { TemplateDocument } from "@/lib/templates/document";
import { getPublishedCollectionPage, getPublishedTheme } from "@/services/storefront.service";

/** A collection page, drawn by the store's published collection design. Unknown or inactive collections are a 404. */

type Params = { params: Promise<{ slug: string; collectionSlug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, collectionSlug } = await params;
  const page = await getPublishedCollectionPage(slug, collectionSlug);
  if (!page) return { title: "Collection not found" };
  const title = String(page.resource.name);
  const description = (page.resource.description as string | null) ?? undefined;
  const image = catalogImageUrl(page.resource.image_path) ?? shareImageFromTheme(await getPublishedTheme(slug));
  return { title, description, ...shareMetadata({ title: `${title} | ${page.store.name}`, description: description || page.store.description, siteName: page.store.name, image }) };
}

export default async function CollectionPage({ params }: Params) {
  const { slug, collectionSlug } = await params;
  if (slug !== slug.toLowerCase()) notFound();
  const page = await getPublishedCollectionPage(slug, collectionSlug);
  if (!page) notFound();
  return <PublishedView store={page.store} frame={page} basePath={await getStorefrontBasePath(slug)} document={page.layout.template.document as unknown as TemplateDocument} resource={page.resource} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { TrackViewItem } from "@/components/storefront/tracking/track-view-item";
import { catalogImageUrl, shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import type { TemplateDocument } from "@/lib/templates/document";
import { getPublishedProductPage, getPublishedTheme } from "@/services/storefront.service";

/** A product page of the store, drawn by the store's published product design. Unknown or inactive products are a 404. */

type Params = { params: Promise<{ slug: string; productSlug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, productSlug } = await params;
  const page = await getPublishedProductPage(slug, productSlug);
  if (!page) return { title: "Product not found" };
  const title = String(page.resource.name);
  const description = (page.resource.short_description as string | null) ?? undefined;
  const image = catalogImageUrl(page.resource.image_path) ?? shareImageFromTheme(await getPublishedTheme(slug));
  return { title, description, ...shareMetadata({ title: `${title} | ${page.store.name}`, description: description || page.store.description, siteName: page.store.name, image }) };
}

export default async function ProductPage({ params }: Params) {
  const { slug, productSlug } = await params;
  if (slug !== slug.toLowerCase()) notFound();
  const page = await getPublishedProductPage(slug, productSlug);
  if (!page) notFound();
  return (
    <>
      <PublishedView store={page.store} frame={page} basePath={await getStorefrontBasePath(slug)} document={page.layout.template.document as unknown as TemplateDocument} resource={page.resource} />
      <TrackViewItem slug={String(page.resource.slug)} name={String(page.resource.name)} priceMinor={Number(page.resource.price_minor)} currency={page.store.currency} />
    </>
  );
}

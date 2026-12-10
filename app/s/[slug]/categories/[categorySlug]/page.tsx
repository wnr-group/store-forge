import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { categoryDocument } from "@/lib/storefront/documents";
import { catalogImageUrl, shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import { getCategoryPage, getPublishedTheme } from "@/services/storefront.service";

/**
 * One category of the store: the trail to it, its subcategories and the products assigned to it directly. "Not found" when the
 * store has category navigation off, or the category is unknown, inactive or under an inactive category.
 */

type Params = { params: Promise<{ slug: string; categorySlug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, categorySlug } = await params;
  const page = await getCategoryPage(slug, categorySlug);
  if (!page) return { title: "Page not found" };
  const title = page.resource.name;
  const description = page.resource.description ?? undefined;
  const image = catalogImageUrl(page.resource.image_path) ?? shareImageFromTheme(await getPublishedTheme(slug));
  return { title, description, ...shareMetadata({ title: `${title} | ${page.store.name}`, description: description || page.store.description, siteName: page.store.name, image }) };
}

export default async function CategoryPage({ params }: Params) {
  const { slug, categorySlug } = await params;
  if (slug !== slug.toLowerCase() || categorySlug !== categorySlug.toLowerCase()) notFound();
  const page = await getCategoryPage(slug, categorySlug);
  if (!page) notFound();
  // A category with subcategories and no products of its own leads on to them; any other category lists its products (or says it has none).
  const showProducts = page.resource.products.length > 0 || page.resource.children.length === 0;
  return <PublishedView store={page.store} frame={page.frame} basePath={await getStorefrontBasePath(slug)} document={categoryDocument(showProducts)} resource={page.resource} />;
}

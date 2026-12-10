import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublishedView } from "@/components/storefront/published-view";
import { getStorefrontBasePath } from "@/lib/storefront/base-path";
import { productListDocument } from "@/lib/storefront/documents";
import { shareImageFromTheme, shareMetadata } from "@/lib/storefront/seo";
import { getPublicStorefront, getPublishedFrame, getPublishedTheme } from "@/services/storefront.service";

/** Every active product of the store. */

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const store = await getPublicStorefront(slug);
  if (!store) return { title: "Store not found" };
  const title = "All products";
  return { title, ...shareMetadata({ title: `${title} | ${store.name}`, description: store.description, siteName: store.name, image: shareImageFromTheme(await getPublishedTheme(slug)) }) };
}

export default async function ProductsPage({ params }: Params) {
  const { slug } = await params;
  if (slug !== slug.toLowerCase()) notFound();
  const store = await getPublicStorefront(slug);
  if (!store) notFound();
  const frame = await getPublishedFrame(slug);
  return <PublishedView store={store} frame={frame} basePath={await getStorefrontBasePath(slug)} document={productListDocument("All products")} page="products" />;
}

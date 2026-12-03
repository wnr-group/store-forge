import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPageView, contentPageMetadata } from "@/components/storefront/content-page";

/**
 * A published content page (About, Contact...) at the root of the store's address. Static routes such as /products win over
 * this one. A page written under Pages wins over a theme's designed About or Contact; when the store wrote none, the theme's
 * designed page is shown, if it has one.
 */

type Params = { params: Promise<{ slug: string; pageSlug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, pageSlug } = await params;
  return contentPageMetadata(slug, pageSlug);
}

export default async function ContentPage({ params }: Params) {
  const { slug, pageSlug } = await params;
  if (slug !== slug.toLowerCase() || pageSlug !== pageSlug.toLowerCase()) notFound();
  return <ContentPageView slug={slug} pageSlug={pageSlug} />;
}

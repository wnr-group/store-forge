import Image from "next/image";
import { StoreLink as Link } from "@/components/storefront/store-link";
import { ChevronRight } from "lucide-react";
import { categoryHref, type CategoryCrumb, type StorefrontCategory } from "@/lib/storefront/category-tree";
import { publicImageUrl } from "@/lib/storage/paths";
import { cn } from "@/lib/utils";
import type { ComponentNode } from "@/lib/templates/document";
import type { CategoryDetailData, CategoryIndexData, RenderContext } from "../types";
import { CONTAINER, ImagePlaceholder, RADIUS } from "../ui";

interface CategoryBrowserSectionProps {
  node: ComponentNode;
  context: RenderContext;
  sectionId?: string;
}

/** Generic words of the category pages. Every category name, description, picture and link comes from the store's own data. */
export const CATEGORY_LABELS = {
  home: "Home",
  index: "Categories",
  empty: "No categories to show yet.",
} as const;

/**
 * Category navigation, shared by every look: the trail back up the hierarchy, the page heading (with the category's description)
 * and a tile for each subcategory. It draws with the theme's own colours, corners and page width, so Boutique, Market and Sport
 * each get it in their style; the products of a category are listed by the look's own product grid underneath. It knows nothing
 * about how many levels a store uses or what they are: a tile leads one level down, at any depth, until a category has none.
 * Only the generated category documents use this section; it is not offered in the editor.
 */
export function CategoryBrowserSection({ context, sectionId }: CategoryBrowserSectionProps) {
  const resource = context.resource as CategoryDetailData | CategoryIndexData | undefined;
  if (resource?.kind !== "category" && resource?.kind !== "category-index") return null;
  const basePath = String(context.basePath ?? "");
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};
  const isIndex = resource.kind === "category-index";
  const title = isIndex ? CATEGORY_LABELS.index : resource.name;
  const description = isIndex ? null : (resource.description ?? null);
  const children = resource.children ?? [];

  return (
    <section className={cn(CONTAINER, "pt-6 pb-4 sm:pt-8")} {...sfProps}>
      <CategoryTrail basePath={basePath} crumbs={isIndex ? [] : resource.breadcrumb} />
      <div className="mt-4 max-w-3xl space-y-2">
        <h1 className="text-2xl leading-tight tracking-tight text-foreground sm:text-3xl lg:text-4xl">{title}</h1>
        {description ? <p className="text-sm whitespace-pre-line text-muted-foreground sm:text-base">{description}</p> : null}
      </div>
      {children.length > 0 ? (
        <CategoryTiles categories={children} basePath={basePath} label={isIndex ? CATEGORY_LABELS.index : resource.name} />
      ) : isIndex ? (
        <p className={cn("mt-8 border border-dashed border-border py-12 text-center text-sm text-muted-foreground", RADIUS)}>{CATEGORY_LABELS.empty}</p>
      ) : null}
    </section>
  );
}

/**
 * Home, then each category from the top level down; the last one is the current page and is not a link. On the index the trail
 * is Home and the index itself. With `current` (a product page), every category is a link and `current` is the page.
 */
export function CategoryTrail({ basePath, crumbs, current }: { basePath: string; crumbs: readonly CategoryCrumb[]; current?: string }) {
  const items: { label: string; href?: string }[] = [{ label: CATEGORY_LABELS.home, href: basePath || "/" }];
  if (current !== undefined) {
    crumbs.forEach((c) => items.push({ label: c.name, href: categoryHref(c.slug, basePath) }));
    items.push({ label: current });
  } else if (crumbs.length === 0) items.push({ label: CATEGORY_LABELS.index });
  else crumbs.forEach((c, i) => items.push(i === crumbs.length - 1 ? { label: c.name } : { label: c.name, href: categoryHref(c.slug, basePath) }));
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={`${i}-${it.label}`} className="flex min-w-0 items-center gap-1">
            {i > 0 ? <ChevronRight className="size-3.5 shrink-0 opacity-60" aria-hidden /> : null}
            {it.href ? (
              <Link href={it.href} className="hover:text-foreground hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate text-foreground">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** One tile per category: its picture (or the theme's placeholder) and its name, linking to its page. Two per row on phones. */
function CategoryTiles({ categories, basePath, label }: { categories: StorefrontCategory[]; basePath: string; label: string }) {
  return (
    <ul aria-label={label} className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
      {categories.map((c, i) => {
        const img = publicImageUrl(c.image_path);
        return (
          <li key={c.id} className="min-w-0">
            <Link
              href={categoryHref(c.slug, basePath)}
              data-sf-card=""
              data-sf-category={c.id}
              className={cn("group flex h-full flex-col overflow-hidden border border-border bg-background outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", RADIUS)}
            >
              <span className="relative block aspect-[4/3] w-full overflow-hidden bg-muted">
                {img ? (
                  <Image src={img} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" priority={i < 4} className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]" />
                ) : (
                  <ImagePlaceholder className="absolute inset-0" icon={false} />
                )}
              </span>
              <span className="flex flex-1 items-center justify-between gap-2 p-3 sm:p-4">
                <span className="min-w-0 text-sm leading-snug font-medium break-words text-foreground sm:text-base">{c.name}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

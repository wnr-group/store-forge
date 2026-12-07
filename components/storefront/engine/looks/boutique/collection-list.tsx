import Image from "next/image";
import { StoreLink as Link } from "@/components/storefront/store-link";
import { publicImageUrl } from "@/lib/storage/paths";
import { cn } from "@/lib/utils";
import { readCollectionCardParts } from "@/lib/templates/card-parts";
import { ImagePlaceholder, SECTION_Y } from "../../ui";
import { SHELL } from "./shell";
import type { SectionProps } from "..";
import { DisplayHeading, Eyebrow } from "./eyebrow";

/** Phone and tablet columns for the chosen column count: the classes, the width the tablet layout starts at, and how many columns it has. */
const TABLET: Record<number, { cls: string; min: number; cols: number }> = {
  2: { cls: "grid-cols-2", min: 0, cols: 2 },
  3: { cls: "grid-cols-2 md:grid-cols-3", min: 768, cols: 3 },
  4: { cls: "grid-cols-2 md:grid-cols-4", min: 768, cols: 4 },
  5: { cls: "grid-cols-2 sm:grid-cols-3", min: 640, cols: 3 },
  6: { cls: "grid-cols-2 sm:grid-cols-3", min: 640, cols: 3 },
};

/** Desktop columns (written out in full so Tailwind sees every class). */
const DESKTOP: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

/**
 * Columns on desktop. A few columns make every tile very large (three columns of 4:5 pictures on a wide page), so from four collections
 * up the grid never has fewer than four: up to six collections share ONE row, more fill rows of four to six and avoid a lone last tile.
 * One to three collections keep the chosen count. Phones and tablets are unaffected.
 */
export function boutiqueDesktopColumns(columns: number, count: number): number {
  const chosen = Math.min(6, Math.max(2, columns));
  const cols = Math.min(chosen, Math.max(2, count));
  if (count < 4) return cols;
  if (count <= 6) return count;
  const start = Math.max(cols, 4);
  for (let c = start; c <= 6; c++) if (count % c !== 1) return c;
  return start;
}

/** The `sizes` of a tile: the share of the screen it takes at each layout, so the browser asks for the smallest picture that is sharp enough. */
export function boutiqueTileSizes(columns: number, count: number): string {
  const cols = Math.min(Math.min(6, Math.max(2, columns)), Math.max(2, count));
  const tablet = TABLET[cols] ?? TABLET[6];
  const parts = [`(min-width: 1024px) ${Math.ceil(100 / boutiqueDesktopColumns(columns, count))}vw`];
  if (tablet.min > 0) parts.push(`(min-width: ${tablet.min}px) ${Math.ceil(100 / tablet.cols)}vw`);
  parts.push("50vw");
  return parts.join(", ");
}

/** Boutique "shop by category": rounded picture tiles (4:5 on phones and tablets, square on desktop) with the name and count beneath. */
export function BoutiqueCollectionList({ node, context, sectionId }: SectionProps) {
  const title = (node.settings?.title as string) ?? "Collections";
  const eyebrow = (node.settings?.eyebrow as string) ?? "";
  const columns = Math.min(6, Math.max(2, (node.settings?.columns as number) ?? 6));
  const parts = readCollectionCardParts(node.settings, true);
  const showCount = parts.count;
  const collections = context.collections ?? [];
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};
  if (collections.length === 0 && !isPreview) return null;
  const shown = Math.min(columns, Math.max(2, collections.length));
  const gridClass = cn(TABLET[shown]?.cls ?? TABLET[6].cls, DESKTOP[boutiqueDesktopColumns(columns, collections.length)]);
  const sizes = boutiqueTileSizes(columns, collections.length);

  return (
    <section className={cn(SHELL, SECTION_Y)} {...sfProps}>
      <div className="mb-8 space-y-3 md:mb-10">
        <Eyebrow>{eyebrow}</Eyebrow>
        <DisplayHeading>{title}</DisplayHeading>
      </div>
      {collections.length === 0 ? (
        <p className="border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Create collections and they appear here.</p>
      ) : (
        <ul className={cn("grid gap-x-3 gap-y-6 sm:gap-x-5", gridClass)}>
          {collections.map((col, i) => {
            const img = publicImageUrl(col.image_path);
            return (
              <li key={col.slug || col.id} className="min-w-0">
                <Link href={`/collections/${col.slug}`} data-sf-card="" data-sf-collection={col.id} className="group block outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[1.375rem] bg-muted lg:aspect-square">
                    {img && parts.image ? (
                      <Image src={img} alt="" fill priority={i < 3} sizes={sizes} className="object-cover transition-transform duration-500 ease-[cubic-bezier(.22,.61,.36,1)] group-hover:scale-[1.05] motion-reduce:transition-none" />
                    ) : (
                      <ImagePlaceholder className="absolute inset-0" />
                    )}
                  </div>
                  <div className="mt-3 px-1">
                    {parts.title ? (
                      <h3 className="text-lg leading-tight tracking-[-0.01em] text-foreground" style={{ fontFamily: "var(--sf-font-heading)", fontWeight: "var(--sf-font-heading-weight, 500)" }}>
                        {col.name}
                      </h3>
                    ) : null}
                    {showCount && typeof col.product_count === "number" ? (
                      <p className="mt-0.5 text-[12px] text-muted-foreground">
                        {col.product_count} {col.product_count === 1 ? "piece" : "pieces"}
                      </p>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

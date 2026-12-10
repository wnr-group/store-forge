import Image from "next/image";
import { cn } from "@/lib/utils";
import { renderBlockComponent } from "../../blocks";
import { resolveImage } from "../../ui";
import { SHELL } from "./shell";
import type { SectionProps } from "..";
import { DisplayHeading, Eyebrow } from "./eyebrow";
import { HeroPanelSlider } from "./hero-panel-slider";

/** The picture settings, in order: the large picture, then up to three small ones. */
const PICTURE_SETTINGS = ["image", "image2", "image3", "image4"] as const;

/**
 * Boutique hero: a rounded panel in the theme's primary colour. The text sits on the left, with live counts from the
 * store as its figures; on the right are the pictures the merchant added (up to four): one fills the panel, two or more share it as a large picture
 * with the rest stacked beside it. With none, the panel is left out and the text takes the whole hero.
 */
export function BoutiqueHero({ node, context, sectionId }: SectionProps) {
  const store = context.store;
  const heading = (node.settings?.heading as string) || store.name;
  const subheading = (node.settings?.subheading as string) || store.description || null;
  const blocks = node.blocks ?? {};
  // Pictures from "Hero slide" blocks the merchant added: this hero shows them in its picture panel (the first large, the next two
  // small) instead of sliding. A slide that plays a video has no picture and is skipped.
  const slidePictures = (node.block_order ?? Object.keys(blocks))
    .map((id) => blocks[id])
    .filter((b) => b?.type === "hero-slide" && b.settings?.mediaType !== "video")
    .map((b) => resolveImage(b.settings?.image))
    .filter((p) => p.url);
  // Up to four pictures: slot i is the i-th slide's picture, else the i-th picture setting. Empty slots are dropped so the rest
  // close up; the panel's layout follows how many are left. Collection pictures are never borrowed to fill it.
  const pictures = PICTURE_SETTINGS.map((key, i) => slidePictures[i] ?? resolveImage(node.settings?.[key]))
    .filter((p): p is { url: string; alt: string } => p.url !== null)
    .map((p, i) => ({ key: `pic-${i}`, src: p.url, alt: p.alt }));
  // Two or more hero slides with a picture make the panel a slideshow of those pictures; fewer, and the panel is the still layout below.
  const slideshow = slidePictures.length >= 2 ? slidePictures.slice(0, 10).map((p) => ({ src: p.url as string, alt: p.alt })) : null;
  const seconds = Math.min(12, Math.max(3, Number(node.settings?.slideSeconds ?? 5)));
  const autoplay = node.settings?.autoplay !== false;
  const ids = (node.block_order ?? Object.keys(blocks)).filter((id) => blocks[id]?.type !== "hero-slide");
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};

  const productCount = (store.products ?? []).length;
  const collections = context.collections ?? [];
  const stats = [
    productCount > 0 ? { value: productCount, label: productCount === 1 ? "product" : "products" } : null,
    collections.length > 0 ? { value: collections.length, label: collections.length === 1 ? "collection" : "collections" } : null,
  ].filter((s): s is { value: number; label: string } => s !== null);
  const [main, ...side] = pictures;

  return (
    <section className={cn(SHELL, "pt-4 md:pt-6")} {...sfProps}>
      <div className={cn("grid grid-cols-1 overflow-hidden rounded-[28px] bg-primary text-primary-foreground", (main || slideshow) && "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]")}>
        <div className={cn("flex min-w-0 flex-col justify-center gap-6 px-6 py-10 sm:px-10 md:py-14 lg:px-14 lg:py-16", !main && !slideshow && "lg:py-20")}>
          <Eyebrow tone="dark">{store.name}</Eyebrow>
          <DisplayHeading as="h1" tone="dark" className="text-[2.5rem] leading-[1.05] sm:text-5xl lg:text-[3.5rem]">
            {heading}
          </DisplayHeading>
          {subheading ? <p className="max-w-md text-[15px] leading-7 text-pretty text-white/75">{subheading}</p> : null}
          {ids.length > 0 ? (
            <div className="flex flex-wrap gap-3 [&>div]:pt-0 [&_a]:h-12 [&_a]:rounded-full [&_a]:border [&_a]:border-white/35 [&_a]:bg-transparent [&_a]:px-7 [&_a]:text-[14px] [&_a]:font-medium [&_a]:text-white [&_a]:shadow-none [&_a]:transition-colors [&_a]:duration-200 [&_a:hover]:bg-white/10 [&>div:first-child_a]:border-white [&>div:first-child_a]:bg-white [&>div:first-child_a]:text-primary [&>div:first-child_a:hover]:bg-[#e9d6b8]">
              {ids.map((id) => renderBlockComponent(blocks[id], context, id))}
            </div>
          ) : null}
          {stats.length > 0 ? (
            <dl className="mt-2 flex gap-10 border-t border-white/15 pt-6">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="text-[2rem] leading-none" style={{ fontFamily: "var(--sf-font-heading)" }}>
                    {s.value}
                    <span className="mt-1.5 block text-[11px] font-medium uppercase tracking-[0.18em] text-white/60" style={{ fontFamily: "var(--sf-font-body)" }}>
                      {s.label}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        {slideshow ? (
          <div className="p-3 sm:p-4 lg:p-5">
            <HeroPanelSlider pictures={slideshow} seconds={seconds} autoplay={autoplay} />
          </div>
        ) : main ? (
          // Below desktop the large picture has the full width and the small ones sit in a row under it.
          <div className={cn("grid grid-cols-1 content-start gap-3 p-3 sm:p-4 lg:content-stretch lg:p-5", side.length > 0 && "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]")}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-[22px] bg-white/5 sm:aspect-[4/3] lg:aspect-auto lg:min-h-[28rem]">
              <Image src={main.src} alt={main.alt} fill priority sizes={side.length > 0 ? "(min-width: 1024px) 28vw, 100vw" : "(min-width: 1024px) 45vw, 100vw"} className="object-cover" />
            </div>
            {side.length > 0 ? (
              <div className={cn("grid gap-3 lg:grid-cols-1", side.length === 2 && "grid-cols-2 lg:grid-rows-2", side.length === 3 && "grid-cols-3 lg:grid-rows-3")}>
                {side.map((t) => (
                  <div key={t.key} className={cn("relative overflow-hidden rounded-[22px] bg-white/5 lg:aspect-auto", side.length > 1 ? "aspect-[3/4] sm:aspect-[4/3]" : "aspect-[4/3] sm:aspect-[16/9]")}>
                    <Image src={t.src} alt={t.alt} fill sizes={side.length > 1 ? "(min-width: 1024px) 18vw, 50vw" : "(min-width: 1024px) 18vw, 100vw"} className="object-cover" />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

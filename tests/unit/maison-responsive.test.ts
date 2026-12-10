import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string }) => h("img", { src: p.src, alt: p.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

import { BoutiqueHero } from "@/components/storefront/engine/looks/boutique/hero";
import { BoutiqueImageWithText } from "@/components/storefront/engine/looks/boutique/image-with-text";

/**
 * The Maison (Boutique) layout rules that keep pages usable on small and tall screens. These check the classes only; how they
 * look at each width has to be seen in a browser.
 */

vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");

const read = (path: string) => readFileSync(path, "utf8");
const BOUTIQUE = "components/storefront/engine/looks/boutique";

describe("image with text", () => {
  const render = (settings: Record<string, unknown>) => renderToStaticMarkup(createElement(BoutiqueImageWithText, { node: { type: "image-with-text", settings }, context: { store: { name: "Acme", slug: "acme" }, mode: "public" } } as never));

  it("gives a plain medium picture a little less than half, on whichever side it is", () => {
    expect(render({})).toContain("lg:grid-cols-[5fr_6fr]");
    expect(render({ imagePosition: "right" })).toContain("lg:grid-cols-[6fr_5fr]");
  });

  it("keeps the 4:5 picture and limits its width below desktop", () => {
    const html = render({});
    expect(html).toContain("aspect-[4/5]");
    expect(html).toContain("mx-auto w-full max-w-[34rem] lg:max-w-none");
  });

  it("caps a plain small picture at 22rem at every width, left aligned", () => {
    for (const imagePosition of ["left", "right"]) {
      const html = render({ imageWidth: "small", imagePosition });
      expect(html).toContain("w-full max-w-[22rem] lg:max-w-none");
      expect(html).not.toContain("mx-auto w-full max-w-[22rem]");
      expect(html).toContain("aspect-[4/5]");
    }
  });

  it("gives each plain width its column on whichever side the picture is", () => {
    for (const [settings, cols] of [
      [{ imageWidth: "small" }, "lg:grid-cols-[min(30%,22rem)_minmax(0,1fr)]"],
      [{ imageWidth: "small", imagePosition: "right" }, "lg:grid-cols-[minmax(0,1fr)_min(30%,22rem)]"],
      [{ imageWidth: "large" }, "lg:grid-cols-[3fr_2fr]"],
      [{ imageWidth: "large", imagePosition: "right" }, "lg:grid-cols-[2fr_3fr]"],
    ] as const) {
      const html = render(settings);
      expect(html).toContain(cols);
      expect(html).not.toContain("max-w-[34rem] lg:max-w-none");
    }
  });

  it("leaves the panel style as it was", () => {
    for (const imagePosition of ["left", "right"]) {
      for (const [imageWidth, cols] of [
        ["small", "lg:grid-cols-[2fr_3fr]"],
        ["medium", "lg:grid-cols-2"],
        ["large", "lg:grid-cols-[3fr_2fr]"],
      ] as const) {
        const html = render({ variant: "panel", imageWidth, imagePosition });
        expect(html).toContain(cols);
        expect(html).not.toContain("max-w-[22rem]");
        expect(html).not.toContain("max-w-[34rem] lg:max-w-none");
      }
    }
  });
});

describe("hero", () => {
  const picture = (i: number) => ({ path: `https://cdn.example.com/p${i}.webp` });
  const html = (settings: Record<string, unknown>, blocks: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(BoutiqueHero, {
        node: { type: "hero", settings: { heading: "Spring", ...settings }, blocks, block_order: Object.keys(blocks) },
        context: { store: { name: "Acme", slug: "acme", products: [] }, mode: "public", collections: [] },
      } as never),
    );
  /** A hero with this many of the merchant's own pictures (the large one first, then up to three small ones). */
  const render = (count: number) => html(Object.fromEntries(["image", "image2", "image3", "image4"].slice(0, count).map((key, i) => [key, picture(i)])));

  const LARGE = "relative aspect-[4/5] overflow-hidden rounded-[22px] bg-white/5 sm:aspect-[4/3] lg:aspect-auto lg:min-h-[28rem]";
  const HERO_SPLIT = "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]";
  const PANEL_SPLIT = "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]";

  it("gives the main picture the full width below desktop, taller on phones than on tablets", () => {
    for (const count of [1, 2, 3, 4]) {
      expect(render(count)).toContain(LARGE);
      expect(render(count)).toContain('class="grid grid-cols-1 content-start gap-3');
      expect(render(count).match(/<img /g)).toHaveLength(count);
    }
  });

  it("puts two or three small pictures in a row under it, a column on desktop, and lets a single one fill the row", () => {
    expect(render(2)).toContain("aspect-[4/3] sm:aspect-[16/9]");
    expect(render(2)).not.toMatch(/grid-cols-[23]\b/);
    expect(render(3)).toContain('class="grid gap-3 lg:grid-cols-1 grid-cols-2 lg:grid-rows-2"');
    expect(render(4)).toContain('class="grid gap-3 lg:grid-cols-1 grid-cols-3 lg:grid-rows-3"');
    // Every small picture in a row keeps that shape.
    for (const count of [3, 4]) expect(render(count).match(/lg:aspect-auto aspect-\[3\/4\] sm:aspect-\[4\/3\]"/g)).toHaveLength(count - 1);
    // Rows set inline would apply on phones too, leaving blank space under the row.
    for (const count of [3, 4]) expect(render(count)).not.toContain("grid-template-rows");
  });

  it("splits into desktop columns only for what there is to show, with text that can shrink", () => {
    expect(render(0)).not.toContain(HERO_SPLIT);
    expect(render(0)).not.toContain(PANEL_SPLIT);
    expect(render(0)).not.toContain("<img");
    expect(render(1)).toContain(HERO_SPLIT);
    expect(render(1)).not.toContain(PANEL_SPLIT);
    expect(render(2)).toContain(PANEL_SPLIT);

    const slide = (i: number) => ({ type: "hero-slide", settings: { mediaType: "image", image: picture(i) }, blocks: {}, block_order: [] });
    const slideshow = html({}, { a: slide(0), b: slide(1) });
    expect(slideshow).toContain('aria-roledescription="carousel"');
    expect(slideshow).toContain(HERO_SPLIT);
    expect(slideshow).not.toContain(PANEL_SPLIT);

    for (const out of [render(0), render(4), slideshow]) {
      expect(out).toContain("grid grid-cols-1 overflow-hidden rounded-[28px]");
      expect(out).toContain("flex min-w-0 flex-col justify-center");
    }
  });
});

describe("header", () => {
  const header = read(`${BOUTIQUE}/header.tsx`);

  it("never translates the box that holds search and the account menu, which are placed against the screen", () => {
    expect(header).toContain('<div className="relative top-[5px] flex items-center');
    expect(header).not.toMatch(/translate-y-\[5px\][^"]*justify-self-end/);
  });

  it("narrows the icons and wordmark on phones, keeping 44px of height", () => {
    expect(header).toContain("h-11 w-10 shrink-0 sm:w-11");
    expect(header).toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(header).toContain("text-[1.125rem] sm:text-[1.375rem]");
  });
});

describe("overlays and the chat button", () => {
  it("hides the button while search or the account menu is open", () => {
    expect(read("app/globals.css")).toContain("body:has([data-sf-overlay]) .sf-whatsapp");
    expect(read("components/storefront/search-overlay.tsx")).toContain('<div data-sf-overlay="" className="fixed inset-0');
    expect(read("components/storefront/account-menu.tsx")).toMatch(/data-sf-overlay=""\s+role="menu"/);
  });
});

describe("product page on tall screens", () => {
  it("never lets the Maison gallery take more than half the screen's width", () => {
    expect(read("components/storefront/engine/sections/main-product.tsx")).toContain('compact && !stacked && "lg:w-[min(calc((100svh-9rem)*0.68),50vw)] lg:min-w-[22rem]"');
  });
});

describe("touch screens", () => {
  it("uses 16px text in the search field and sort menu below desktop, so iOS does not zoom", () => {
    expect(read("components/storefront/engine/search-box.tsx")).toContain("text-[16px] md:text-[15px]");
    expect(read(`${BOUTIQUE}/sortable-grid.tsx`)).toContain("text-[16px] text-foreground md:text-[13px]");
  });

  it("widens small controls' hit areas only where the pointer is a finger", () => {
    expect(read("app/globals.css")).toMatch(/@media \(pointer: coarse\) \{\s*\.sf-hit \{/);
    for (const file of ["components/storefront/cart/qty-stepper.tsx", "components/storefront/cart/cart-drawer.tsx", "components/storefront/cart/cart-page.tsx"]) expect(read(file)).toContain("sf-hit");
  });
});

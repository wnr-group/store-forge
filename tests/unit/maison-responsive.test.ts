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
  const render = (tiles: number) =>
    renderToStaticMarkup(
      createElement(BoutiqueHero, {
        node: { type: "hero", settings: { heading: "Spring" } },
        context: { store: { name: "Acme", slug: "acme", products: [] }, mode: "public", collections: Array.from({ length: tiles }, (_, i) => ({ name: `C${i}`, slug: `c${i}`, image_path: `t/c${i}.jpg` })) },
      } as never),
    );

  it("gives the main picture the full width below desktop, taller on phones than on tablets", () => {
    for (const tiles of [0, 1, 2]) expect(render(tiles)).toContain("relative aspect-[4/5] overflow-hidden rounded-[22px] bg-white/5 sm:aspect-[4/3] lg:aspect-auto lg:min-h-[28rem]");
  });

  it("puts two collection pictures in a row, and lets a single one fill it", () => {
    expect(render(2)).toContain("grid gap-3 lg:grid-cols-1 grid-cols-2");
    expect(render(2)).toContain("aspect-[3/4] sm:aspect-[4/3]");
    expect(render(1)).not.toContain("grid-cols-2");
    expect(render(1)).toContain("aspect-[4/3] sm:aspect-[16/9]");
  });

  it("keeps the desktop columns only when there are collection pictures", () => {
    expect(render(2)).toContain("lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]");
    expect(render(0)).not.toContain("lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]");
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

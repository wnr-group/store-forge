import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoutiqueHero } from "@/components/storefront/engine/looks/boutique/hero";
import type { RenderContext } from "@/components/storefront/engine/types";
import type { ComponentNode } from "@/lib/templates/document";

const ctx = { mode: "public", store: { name: "S", slug: "s", products: [] }, collections: [] } as unknown as RenderContext;
const pic = (name: string) => ({ path: `https://x.test/${name}.webp` });
const slide = (name: string, mediaType = "image"): ComponentNode => ({ type: "hero-slide", settings: { mediaType, image: pic(name) }, blocks: {}, block_order: [] });
const hero = (settings: Record<string, unknown>, blocks: Record<string, ComponentNode> = {}): ComponentNode => ({ type: "hero", settings, blocks, block_order: Object.keys(blocks) });
const sources = (node: ComponentNode) => (renderToStaticMarkup(createElement(BoutiqueHero, { node, context: ctx })).match(/src="[^"]*"/g) ?? []).map((s) => decodeURIComponent(s));

describe("Boutique (Maison) hero pictures", () => {
  it("shows the pictures of its hero slides: the first large, the next two small", () => {
    const out = sources(hero({}, { a: slide("one"), b: slide("two"), c: slide("three") })).join(" ");
    for (const name of ["one", "two", "three"]) expect(out).toContain(`${name}.webp`);
  });
  it("shows the three picture settings when there are no slides", () => {
    const out = sources(hero({ image: pic("big"), image2: pic("small1"), image3: pic("small2") })).join(" ");
    for (const name of ["big", "small1", "small2"]) expect(out).toContain(`${name}.webp`);
  });
  it("skips a video slide", () => {
    const out = sources(hero({ image: pic("fallback") }, { a: slide("clip", "video") })).join(" ");
    expect(out).not.toContain("clip.webp");
    expect(out).toContain("fallback.webp");
  });
  it("shows up to four pictures from the settings and never more", () => {
    const out = sources(hero({ image: pic("a"), image2: pic("b"), image3: pic("c"), image4: pic("d") })).join(" ");
    for (const name of ["a", "b", "c", "d"]) expect(out).toContain(`/${name}.webp`);
  });
  it("closes up the gaps: a removed picture is not replaced by anything", () => {
    const out = sources(hero({ image: pic("a"), image3: pic("c") })).join(" ");
    expect(out).toContain("/a.webp");
    expect(out).toContain("/c.webp");
    expect(out.match(/\.webp/g)).toHaveLength(2);
  });
  it("never borrows a collection's picture when the hero has none", () => {
    const withCollections = { ...ctx, collections: [{ slug: "x", name: "X", image_path: "tenant/x.webp" }, { slug: "y", name: "Y", image_path: "tenant/y.webp" }] } as unknown as RenderContext;
    const html = renderToStaticMarkup(createElement(BoutiqueHero, { node: hero({}), context: withCollections }));
    expect(html).not.toContain("x.webp");
    expect(html).not.toContain("y.webp");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("aspect-[3/4]"); // no empty picture panel either
  });
  it("turns two or more slides into one slideshow panel with controls", () => {
    const html = renderToStaticMarkup(createElement(BoutiqueHero, { node: hero({}, { a: slide("one"), b: slide("two"), c: slide("three") }), context: ctx }));
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain("Next picture");
    expect(html).toContain("Pause the slideshow");
    expect((html.match(/aria-roledescription="slide"/g) ?? []).length).toBe(3);
  });
  it("keeps the still panel for a single slide, and offers no pause when autoplay is off", () => {
    const one = renderToStaticMarkup(createElement(BoutiqueHero, { node: hero({}, { a: slide("one") }), context: ctx }));
    expect(one).not.toContain("carousel");
    const manual = renderToStaticMarkup(createElement(BoutiqueHero, { node: hero({ autoplay: false }, { a: slide("one"), b: slide("two") }), context: ctx }));
    expect(manual).toContain("Next picture");
    expect(manual).not.toContain("Pause the slideshow");
  });
});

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
});

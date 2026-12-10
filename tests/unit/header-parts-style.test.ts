import { describe, expect, it } from "vitest";
import { documentsCss } from "@/lib/editor/render";
import { isHeaderPart, partOrderCss, readPartOrder, readPartStyle, withoutPartStyle, withPartStyle } from "@/lib/editor/parts";
import { getRegistry } from "@/lib/templates/registry/index";
import { validateDocument } from "@/lib/templates/engine/validate";
import { createState, resetPartStyle, setPartOrder, setPartStyle } from "@/lib/themes/editor/state";
import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";

const registry = getRegistry();
const header = (settings: Record<string, unknown> = {}): ComponentNode => ({ type: "header", settings, blocks: {}, block_order: [] });
const doc = (settings: Record<string, unknown> = {}): TemplateDocument => ({ schemaVersion: 1, layout: "classic", order: ["h"], sections: { h: header(settings) } });
const TENANT = "11111111-1111-4111-8111-111111111111";

describe("header parts", () => {
  it("knows its five parts", () => {
    for (const p of ["logo", "search", "account", "cart", "wishlist"]) expect(isHeaderPart(p)).toBe(true);
    expect(isHeaderPart("stock")).toBe(false);
  });
  it("sets and clears the style of one part without touching the others", () => {
    const a = withPartStyle({}, "search", "base", "color", "#112233");
    const b = withPartStyle({ _parts: a }, "cart", "base", "color", "#445566");
    expect(readPartStyle({ _parts: b }, "search").base?.color).toBe("#112233");
    expect(readPartStyle({ _parts: b }, "cart").base?.color).toBe("#445566");
    expect(withoutPartStyle({ _parts: b }, "cart")).toEqual({ search: { base: { color: "#112233" } } });
    expect(withPartStyle({ _parts: a }, "search", "base", "color", undefined)).toBeUndefined();
  });
  it("is edited through the editor state", () => {
    let s = createState("p", [{ templateId: "g", kind: "group_header", name: "H", revision: 1, document: doc() as unknown as Record<string, unknown> }]);
    s = setPartStyle(s, "g", "h", "account", "tablet", "opacity", 50);
    expect(((s.docs.g.document as unknown as TemplateDocument).sections.h.settings._parts as Record<string, unknown>).account).toEqual({ tablet: { opacity: 50 } });
    s = resetPartStyle(s, "g", "h", "account");
    expect((s.docs.g.document as unknown as TemplateDocument).sections.h.settings._parts).toBeUndefined();
  });
  it("writes a rule for the part, on every device it was set for", () => {
    const css = documentsCss([doc({ _parts: { search: { base: { color: "#112233" }, mobile: { hidden: true } }, logo: { base: { backgroundColor: "#ffffff" } } } })]);
    expect(css).toContain('[data-sf-part=search][data-sf-part=search]{color:#112233}');
    expect(css).toContain("@media (max-width:767px){");
    expect(css).toContain('[data-sf-part=logo]');
  });
  it("accepts good part styles and refuses bad ones when saving", () => {
    expect(validateDocument("group_header", doc({ _parts: { cart: { base: { color: "#112233" } } } }), registry, { tenantId: TENANT }).ok).toBe(true);
    const bad = validateDocument("group_header", doc({ _parts: { cart: { base: { color: "red; x" } }, nothing: {} } }), registry, { tenantId: TENANT });
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(bad)).toContain("_parts");
  });
  it("gives moved parts their place with one rule each, and nothing for a part that was never moved", () => {
    expect(partOrderCss({})).toBe("");
    const css = partOrderCss({ _partOrder: { cart: -1, search: -3, account: -2 } });
    expect(css).toContain("[data-sf-part=cart],[data-sf-part=cart].contents>*{order:-1}");
    expect(css).toContain("[data-sf-part=search]");
    expect(css).not.toContain("wishlist");
    expect(documentsCss([doc({ _partOrder: { cart: -1 } })])).toContain("order:-1");
  });
  it("never writes an order that is not a whole number or not a part", () => {
    expect(partOrderCss({ _partOrder: { cart: "1; x", search: 1.5 } })).toBe("");
    expect(partOrderCss({ _partOrder: { evil: 1 } })).toBe("");
  });
  it("keeps the order in the editor state, and puts everything back", () => {
    let s = createState("p", [{ templateId: "g", kind: "group_header", name: "H", revision: 1, document: doc() as unknown as Record<string, unknown> }]);
    s = setPartOrder(s, "g", "h", { cart: -1 });
    s = setPartOrder(s, "g", "h", { search: -2 });
    expect(readPartOrder((s.docs.g.document as unknown as TemplateDocument).sections.h.settings)).toEqual({ cart: -1, search: -2 });
    s = setPartOrder(s, "g", "h", undefined);
    expect((s.docs.g.document as unknown as TemplateDocument).sections.h.settings._partOrder).toBeUndefined();
  });
  it("accepts a good order when saving and refuses a bad one", () => {
    expect(validateDocument("group_header", doc({ _partOrder: { cart: -2, logo: 1000 } }), registry, { tenantId: TENANT }).ok).toBe(true);
    expect(validateDocument("group_header", doc({ _partOrder: { cart: 5000 } }), registry, { tenantId: TENANT }).ok).toBe(false);
    expect(validateDocument("group_header", doc({ _partOrder: { cart: "a" } }), registry, { tenantId: TENANT }).ok).toBe(false);
  });
});

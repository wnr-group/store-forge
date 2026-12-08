import { describe, expect, it } from "vitest";
import { documentsCss } from "@/lib/editor/render";
import { isHeaderPart, readPartStyle, withoutPartStyle, withPartStyle } from "@/lib/editor/parts";
import { getRegistry } from "@/lib/templates/registry/index";
import { validateDocument } from "@/lib/templates/engine/validate";
import { createState, resetPartStyle, setPartStyle } from "@/lib/themes/editor/state";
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
});

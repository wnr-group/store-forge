import { describe, expect, it } from "vitest";
import type { TemplateDocument } from "@/lib/templates/document";
import type { ComponentRegistry } from "@/lib/templates/engine/descriptors";
import { insertableTypes, planInsert } from "@/lib/themes/editor/drop";

const registry = {
  sections: { rich: { type: "rich", name: "Rich text", accepts: ["heading", "text"], maxChildren: 3, settings: [] } },
  blocks: {
    heading: { type: "heading", name: "Heading", settings: [] },
    text: { type: "text", name: "Text", settings: [] },
    button: { type: "button", name: "Button", settings: [] },
  },
} as unknown as ComponentRegistry;

const leaf = (type: string) => ({ type, settings: {}, blocks: {}, block_order: [] });
const doc = (): TemplateDocument =>
  ({
    schemaVersion: 1,
    layout: "classic",
    order: ["s"],
    sections: { s: { type: "rich", settings: {}, blocks: { a: leaf("heading"), b: leaf("text") }, block_order: ["a", "b"] } },
  }) as unknown as TemplateDocument;

describe("planInsert", () => {
  it("adds next to an element in its own list", () => {
    expect(planInsert(doc(), "heading", "a", "after", registry)).toEqual({ kind: "block", parentId: "s", sectionId: "s", toIndex: 1 });
    expect(planInsert(doc(), "heading", "b", "before", registry)).toEqual({ kind: "block", parentId: "s", sectionId: "s", toIndex: 1 });
  });

  it("adds at the end of a section dropped on or selected", () => {
    expect(planInsert(doc(), "text", "s", "into", registry)).toEqual({ kind: "block", parentId: "s", sectionId: "s", toIndex: 2 });
  });

  it("says why a section does not take an element", () => {
    const r = planInsert(doc(), "button", "a", "after", registry);
    expect(r.kind).toBe("none");
    expect((r as { reason?: string }).reason).toMatch(/does not take a button/);
  });

  it("offers only what fits, the commonest first", () => {
    expect(insertableTypes(doc(), "a", "after", registry)).toEqual(["heading", "text"]);
  });
});

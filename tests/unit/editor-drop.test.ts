import { describe, expect, it } from "vitest";
import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import { getRegistry } from "@/lib/templates/registry/index";
import { planDrop } from "@/lib/themes/editor/drop";

const registry = getRegistry();
const node = (type: string, blocks: Record<string, ComponentNode> = {}): ComponentNode => ({ type, settings: {}, blocks, block_order: Object.keys(blocks) });
const doc: TemplateDocument = {
  schemaVersion: 1,
  layout: "classic",
  order: ["a", "b", "c"],
  sections: { a: node("rich-text", { h1: node("heading"), t1: node("text"), b1: node("button") }), b: node("image-banner", { h2: node("heading") }), c: node("collection-list") },
};

describe("planDrop", () => {
  it("places a section before or after another", () => {
    expect(planDrop(doc, "c", "a", "before", registry)).toEqual({ kind: "section", toIndex: 0 });
    expect(planDrop(doc, "a", "c", "after", registry)).toEqual({ kind: "section", toIndex: 2 });
    expect(planDrop(doc, "a", "b", "before", registry)).toEqual({ kind: "none" });
  });
  it("reorders an element inside its section", () => {
    expect(planDrop(doc, "h1", "b1", "after", registry)).toEqual({ kind: "block", parentId: "a", toIndex: 2 });
    expect(planDrop(doc, "b1", "h1", "before", registry)).toEqual({ kind: "block", parentId: "a", toIndex: 0 });
  });
  it("moves an element into another section that takes it, next to an element or at the end", () => {
    expect(planDrop(doc, "b1", "h2", "before", registry)).toEqual({ kind: "block", parentId: "b", toIndex: 0 });
    expect(planDrop(doc, "t1", "b", "into", registry)).toEqual({ kind: "block", parentId: "b", toIndex: 1 });
  });
  it("says why an element cannot go into a section that does not take it", () => {
    const plan = planDrop(doc, "t1", "c", "into", registry);
    expect(plan.kind).toBe("none");
    expect(plan.kind === "none" && plan.reason).toMatch(/does not take/);
  });
});

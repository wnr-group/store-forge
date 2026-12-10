import { describe, expect, it } from "vitest";
import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import { findNode } from "@/lib/templates/engine/tree";
import { getRegistry } from "@/lib/templates/registry/index";
import { copyNode, pasteNode } from "@/lib/themes/editor/clipboard";
import { createState, moveBlock } from "@/lib/themes/editor/state";

const registry = getRegistry();
const node = (type: string, settings: Record<string, unknown> = {}, blocks: Record<string, ComponentNode> = {}): ComponentNode => ({ type, settings, blocks, block_order: Object.keys(blocks) });
const doc = (): TemplateDocument => ({
  schemaVersion: 1,
  layout: "classic",
  order: ["a", "b", "c"],
  sections: {
    a: node("rich-text", {}, { h1: node("heading", { text: "Hello" }), t1: node("text", { content: "Body" }), b1: node("button", { label: "Go" }) }),
    b: node("image-banner", {}, { h2: node("heading", { text: "Banner" }) }),
    c: node("collection-list"),
  },
});

describe("copy and paste", () => {
  it("pastes a block with a new id and the same settings", () => {
    const clip = copyNode(doc(), "h1")!;
    const r = pasteNode(doc(), clip, "b", registry);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.id).not.toBe("h1");
    expect(findNode(r.doc, r.id)?.node.settings).toEqual({ text: "Hello" });
    expect(r.doc.sections.b.block_order).toHaveLength(2);
  });
  it("pastes a section with every inner id renewed", () => {
    const r = pasteNode(doc(), copyNode(doc(), "a")!, null, registry);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const copy = r.doc.sections[r.id];
    expect(r.doc.order).toHaveLength(4);
    expect(copy.block_order).toHaveLength(3);
    expect(copy.block_order.some((id) => ["h1", "t1", "b1"].includes(id))).toBe(false);
  });
  it("refuses a block the section does not take, with a reason", () => {
    const r = pasteNode(doc(), copyNode(doc(), "h1")!, "c", registry);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason.length).toBeGreaterThan(5);
  });
  it("needs a target for a block", () => {
    const r = pasteNode(doc(), copyNode(doc(), "h1")!, null, registry);
    expect(r.ok).toBe(false);
  });
});

describe("moving an element to another section", () => {
  const start = () => createState("p", [{ templateId: "p", kind: "index", name: "Home", revision: 1, document: doc() as unknown as Record<string, unknown> }]);
  it("moves a block into a section that accepts it", () => {
    const next = moveBlock(start(), "p", "b", "t1", 0, registry);
    const d = next.docs.p.document as unknown as TemplateDocument;
    expect(d.sections.b.block_order[0]).toBe("t1");
    expect(d.sections.a.block_order).not.toContain("t1");
  });
  it("leaves the page alone when the target refuses it", () => {
    const s = start();
    expect(moveBlock(s, "p", "c", "t1", 0, registry)).toBe(s);
  });
});

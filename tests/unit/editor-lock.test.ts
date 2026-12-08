import { describe, expect, it } from "vitest";
import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import { isLockedAt } from "@/lib/editor/lock";
import { getRegistry } from "@/lib/templates/registry/index";
import { copyNode, pasteNode } from "@/lib/themes/editor/clipboard";
import { planDrop } from "@/lib/themes/editor/drop";
import { createState, duplicateSection, moveBlock, moveSection, removeBlock, removeSection, setLocked, setWholeStyle, toggleSection } from "@/lib/themes/editor/state";
import { validateDocument } from "@/lib/templates/engine/validate";

const registry = getRegistry();
const node = (type: string, settings: Record<string, unknown> = {}, blocks: Record<string, ComponentNode> = {}): ComponentNode => ({ type, settings, blocks, block_order: Object.keys(blocks) });
const doc = (): TemplateDocument => ({ schemaVersion: 1, layout: "classic", order: ["a", "b"], sections: { a: node("rich-text", {}, { h1: node("heading", { text: "x" }), t1: node("text") }), b: node("rich-text") } });
const start = () => createState("p", [{ templateId: "p", kind: "index", name: "Home", revision: 1, document: doc() as unknown as Record<string, unknown> }]);

describe("locks", () => {
  it("a locked element cannot be removed or moved; unlocking brings that back", () => {
    let s = setLocked(start(), "p", "a", "h1", true);
    expect(removeBlock(s, "p", "a", "h1")).toBe(s);
    expect(moveBlock(s, "p", "a", "h1", 1, registry)).toBe(s);
    s = setLocked(s, "p", "a", "h1", false);
    expect(removeBlock(s, "p", "a", "h1")).not.toBe(s);
  });
  it("a locked section protects its elements and itself", () => {
    const s = setLocked(start(), "p", "a", undefined, true);
    expect(isLockedAt(s.docs.p.document as unknown as TemplateDocument, "t1")).toBe(true);
    expect(removeBlock(s, "p", "a", "t1")).toBe(s);
    expect(removeSection(s, "p", "a")).toBe(s);
    expect(moveSection(s, "p", "a", 1, registry)).toBe(s);
    expect(toggleSection(s, "p", "a")).toBe(s);
    expect(removeSection(s, "p", "b")).not.toBe(s);
  });
  it("a style copied from one element replaces the style of another", () => {
    const s = setWholeStyle(start(), "p", "a", "t1", { base: { color: "#112233" } });
    const d = s.docs.p.document as unknown as TemplateDocument;
    expect(d.sections.a.blocks.t1.settings._style).toEqual({ base: { color: "#112233" } });
  });
  it("the saved lock must be true or false", () => {
    const bad = doc();
    bad.sections.a.settings._locked = "yes";
    const bad2 = validateDocument("index", bad, registry, { tenantId: "11111111-1111-4111-8111-111111111111" });
    expect(bad2.ok).toBe(false);
    expect(JSON.stringify(bad2)).toContain("_locked");
    const good = doc();
    good.sections.a.settings._locked = true;
    expect(validateDocument("index", good, registry, { tenantId: "11111111-1111-4111-8111-111111111111" }).ok).toBe(true);
  });
  it("a duplicate, a paste or a saved copy is never born locked", () => {
    const s = setLocked(setLocked(start(), "p", "a", undefined, true), "p", "a", "h1", true);
    const d = s.docs.p.document as unknown as TemplateDocument;
    const copied = copyNode(d, "a")!;
    expect(JSON.stringify(copied.node)).not.toContain("_locked");
    const pasted = pasteNode(d, copied, null, registry);
    expect(pasted.ok && JSON.stringify(pasted.doc.sections[pasted.id])).not.toContain("_locked");
    const dup = duplicateSection(s, "p", "a").docs.p.document as unknown as TemplateDocument;
    const copyId = dup.order[1];
    expect(copyId).not.toBe("a");
    expect(JSON.stringify(dup.sections[copyId])).not.toContain("_locked");
    expect(isLockedAt(dup, copyId)).toBe(false);
  });
  it("nothing can be dropped or pasted into a locked section", () => {
    const d = setLocked(start(), "p", "b", undefined, true).docs.p.document as unknown as TemplateDocument;
    const plan = planDrop(d, "t1", "b", "into", registry);
    expect(plan.kind).toBe("none");
    expect(plan.kind === "none" && plan.reason).toMatch(/locked/);
    const paste = pasteNode(d, copyNode(d, "t1")!, "b", registry);
    expect(paste.ok).toBe(false);
  });
});

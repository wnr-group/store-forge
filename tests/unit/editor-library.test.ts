import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ComponentNode } from "@/lib/templates/document";
import { LIBRARY_LIMIT, readLibrary, removeFromLibrary, saveToLibrary } from "@/lib/themes/editor/library";

const node: ComponentNode = { type: "rich-text", settings: {}, blocks: { h: { type: "heading", settings: { text: "Hi" }, blocks: {}, block_order: [] } }, block_order: ["h"] };
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

describe("saved templates", () => {
  beforeEach(() => {
    (globalThis as { window?: unknown }).window = { localStorage: memory() };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("saves, lists and removes a copy", () => {
    const saved = saveToLibrary("shop", "  Hero band ", { kind: "section", node });
    expect("items" in saved && saved.items[0].name).toBe("Hero band");
    expect(readLibrary("shop")).toHaveLength(1);
    expect(readLibrary("other")).toHaveLength(0);
    const id = readLibrary("shop")[0].id;
    expect(removeFromLibrary("shop", id)).toHaveLength(0);
  });
  it("keeps a copy, not a reference", () => {
    saveToLibrary("shop", "A", { kind: "section", node });
    node.settings.changed = true;
    expect(readLibrary("shop")[0].node.settings.changed).toBeUndefined();
    delete node.settings.changed;
  });
  it("stops at its limit, with a reason", () => {
    for (let i = 0; i < LIBRARY_LIMIT; i += 1) saveToLibrary("shop", `n${i}`, { kind: "block", node });
    const over = saveToLibrary("shop", "one more", { kind: "block", node });
    expect("reason" in over && over.reason).toMatch(/up to/);
  });
  it("ignores anything in storage that is not a saved item, and survives no storage at all", () => {
    (globalThis as { window?: { localStorage: ReturnType<typeof memory> } }).window!.localStorage.setItem("storeforge.editor.library.shop", JSON.stringify([{ id: 1 }, "x", null]));
    expect(readLibrary("shop")).toEqual([]);
    delete (globalThis as { window?: unknown }).window;
    expect(readLibrary("shop")).toEqual([]);
    expect("reason" in saveToLibrary("shop", "A", { kind: "section", node })).toBe(true);
  });
});

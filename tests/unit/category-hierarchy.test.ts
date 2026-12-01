import { describe, expect, it } from "vitest";
import { descendantIds, orderCategories } from "@/lib/categories/hierarchy";

const row = (id: string, name: string, parentId: string | null = null) => ({ id, name, parentId });

describe("orderCategories", () => {
  it("lists each parent followed by its subcategories, alphabetical at each level, with Parent › Child labels", () => {
    const out = orderCategories([row("c1", "Zed", "b"), row("a", "Apparel"), row("b", "Books"), row("c2", "Atlas", "b"), row("a1", "Shirts", "a")]);
    expect(out.map((r) => [r.id, r.level, r.label])).toEqual([
      ["a", 1, "Apparel"],
      ["a1", 2, "Apparel › Shirts"],
      ["b", 1, "Books"],
      ["c2", 2, "Books › Atlas"],
      ["c1", 2, "Books › Zed"],
    ]);
  });
  it("has no depth limit: every level gets its real depth and the full path as its label", () => {
    const out = orderCategories([row("a", "A"), row("b", "B", "a"), row("c", "C", "b"), row("d", "D", "c"), row("e", "E", "d")]);
    expect(out.map((r) => [r.id, r.level, r.label])).toEqual([
      ["a", 1, "A"],
      ["b", 2, "A › B"],
      ["c", 3, "A › B › C"],
      ["d", 4, "A › B › C › D"],
      ["e", 5, "A › B › C › D › E"],
    ]);
  });
  it("keeps a row whose parent is missing as a top-level row", () => {
    expect(orderCategories([row("x", "X", "gone")]).map((r) => [r.id, r.level])).toEqual([["x", 1]]);
  });
  it("still shows rows that are part of a loop", () => {
    const out = orderCategories([row("a", "A", "b"), row("b", "B", "a")]);
    expect(out.map((r) => r.id).sort()).toEqual(["a", "b"]);
  });
});

describe("descendantIds", () => {
  const rows = [row("e", "Electronics"), row("m", "Mobiles", "e"), row("a", "Android", "m"), row("l", "Laptops", "e"), row("b", "Books")];
  it("collects everything below a category at any depth, never the category itself or unrelated rows", () => {
    expect([...descendantIds(rows, "e")].sort()).toEqual(["a", "l", "m"]);
    expect([...descendantIds(rows, "m")]).toEqual(["a"]);
    expect(descendantIds(rows, "b").size).toBe(0);
  });
  it("terminates on a loop and does not include the category itself", () => {
    const loop = [row("a", "A", "b"), row("b", "B", "a")];
    expect([...descendantIds(loop, "a")]).toEqual(["b"]);
  });
});

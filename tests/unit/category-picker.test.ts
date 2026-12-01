import { describe, expect, it } from "vitest";
import { descendantIds } from "@/lib/categories/hierarchy";
import { ancestorIds, buildPickerTree, pathLabel, pathNames, pickerRows, searchPicker, type PickerCategory, type PickerNode } from "@/lib/categories/picker";

const c = (id: string, name: string, parentId: string | null = null, over: Partial<PickerCategory> = {}): PickerCategory => ({ id, name, parentId, ...over });

/** Electronics > (Mobiles > Android, Laptops), Books */
const rows = [c("e", "Electronics"), c("m", "Mobiles", "e"), c("a", "Android", "m"), c("l", "Laptops", "e"), c("b", "Books")];

const shape = (nodes: PickerNode[]): string => nodes.map((n) => (n.children.length ? `${n.name}(${shape(n.children)})` : n.name)).join(",");

describe("buildPickerTree", () => {
  it("nests the categories at any depth, siblings by display order and then name", () => {
    expect(shape(buildPickerTree(rows))).toBe("Books,Electronics(Laptops,Mobiles(Android))");
    const ordered = [c("e", "Electronics"), c("m", "Mobiles", "e", { displayOrder: 1 }), c("l", "Laptops", "e", { displayOrder: 0 }), c("x", "Another", "e", { displayOrder: 1 })];
    expect(shape(buildPickerTree(ordered))).toBe("Electronics(Laptops,Another,Mobiles)");
  });

  it("leaves out the excluded categories together with everything inside them", () => {
    const excluded = new Set(["m", ...descendantIds(rows, "m")]);
    expect(shape(buildPickerTree(rows, excluded))).toBe("Books,Electronics(Laptops)");
  });

  it("keeps the active flag, defaulting to active", () => {
    const [node] = buildPickerTree([c("o", "Off", null, { isActive: false })]);
    expect(node.isActive).toBe(false);
    expect(buildPickerTree([c("x", "X")])[0].isActive).toBe(true);
  });

  it("shows a category whose parent is missing at the top, and never loses one that is part of a loop", () => {
    expect(shape(buildPickerTree([c("x", "Orphan", "gone")]))).toBe("Orphan");
    const loop = [c("a", "A", "b"), c("b", "B", "a")];
    const out = buildPickerTree(loop);
    const names: string[] = [];
    const walk = (list: PickerNode[]) => list.forEach((n) => (names.push(n.name), walk(n.children)));
    walk(out);
    expect(names.sort()).toEqual(["A", "B"]);
  });

  it("has no depth limit", () => {
    const chain = Array.from({ length: 150 }, (_, i) => c(`n${i}`, `N${i}`, i === 0 ? null : `n${i - 1}`));
    let node = buildPickerTree(chain)[0];
    let depth = 1;
    while (node.children.length) {
      node = node.children[0];
      depth++;
    }
    expect(depth).toBe(150);
  });
});

describe("pickerRows", () => {
  const tree = buildPickerTree(rows);
  it("shows a category's children only while it is expanded", () => {
    expect(pickerRows(tree, new Set()).map((r) => r.node.name)).toEqual(["Books", "Electronics"]);
    const open = pickerRows(tree, new Set(["e", "m"]));
    expect(open.map((r) => [r.node.name, r.level, r.hasChildren, r.expanded])).toEqual([
      ["Books", 1, false, false],
      ["Electronics", 1, true, true],
      ["Laptops", 2, false, false],
      ["Mobiles", 2, true, true],
      ["Android", 3, false, false],
    ]);
  });
});

describe("paths", () => {
  it("names the path from the top level down, and its label", () => {
    expect(pathNames(rows, "a")).toEqual(["Electronics", "Mobiles", "Android"]);
    expect(pathLabel(rows, "a")).toBe("Electronics › Mobiles › Android");
    expect(pathLabel(rows, "e")).toBe("Electronics");
    expect(pathLabel(rows, "zzz")).toBe("");
  });

  it("finds the ids above a category, nearest first", () => {
    expect(ancestorIds(rows, "a")).toEqual(["m", "e"]);
    expect(ancestorIds(rows, "e")).toEqual([]);
  });

  it("terminates on a loop", () => {
    const loop = [c("a", "A", "b"), c("b", "B", "a")];
    expect(pathNames(loop, "a").length).toBeLessThanOrEqual(2);
    expect(ancestorIds(loop, "a")).toEqual(["b"]);
  });
});

describe("searchPicker", () => {
  it("finds categories by any part of their path, with the complete path", () => {
    const hits = searchPicker(rows, "andr");
    expect(hits.map((h) => [h.id, h.label, h.context, h.name])).toEqual([["a", "Electronics › Mobiles › Android", "Electronics › Mobiles", "Android"]]);
  });

  it("needs every word to appear in the path, in any order, ignoring case", () => {
    expect(searchPicker(rows, "MOB andr").map((h) => h.id)).toEqual(["a"]);
    expect(searchPicker(rows, "android mobiles").map((h) => h.id)).toEqual(["a"]);
    expect(searchPicker(rows, "android laptops")).toEqual([]);
  });

  it("matches a parent's name too, so a search for it lists everything inside", () => {
    expect(searchPicker(rows, "electronics").map((h) => h.label)).toEqual(["Electronics", "Electronics › Laptops", "Electronics › Mobiles", "Electronics › Mobiles › Android"]);
  });

  it("never offers an excluded category, and returns nothing for an empty search", () => {
    expect(searchPicker(rows, "mobiles", new Set(["m", "a"]))).toEqual([]);
    expect(searchPicker(rows, "   ")).toEqual([]);
  });

  it("limits the number of results", () => {
    const many = Array.from({ length: 120 }, (_, i) => c(`c${i}`, `Item ${String(i).padStart(3, "0")}`));
    expect(searchPicker(many, "item")).toHaveLength(50);
    expect(searchPicker(many, "item", new Set(), 10)).toHaveLength(10);
  });

  it("flags inactive categories", () => {
    expect(searchPicker([c("o", "Off", null, { isActive: false })], "off")[0].isActive).toBe(false);
  });
});

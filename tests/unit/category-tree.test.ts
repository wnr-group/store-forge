import { describe, expect, it } from "vitest";
import { allBranchIds, countMatching, countNodes, defaultExpanded, pruneToMatches, visibleRows, type CategoryTreeNode } from "@/lib/categories/tree";

const node = (id: string, children: CategoryTreeNode[] = [], over: Partial<CategoryTreeNode> = {}): CategoryTreeNode => ({
  id,
  name: id,
  slug: id,
  description: null,
  parentId: null,
  imagePath: null,
  displayOrder: 0,
  isActive: true,
  depth: 1,
  productCount: 0,
  childCount: children.length,
  children,
  ...over,
});

/** Electronics > (Mobiles > Android, Laptops), Books */
const tree = () => [node("electronics", [node("mobiles", [node("android")]), node("laptops")]), node("books")];

describe("visibleRows", () => {
  it("shows only the top level while everything is collapsed", () => {
    expect(visibleRows(tree(), new Set()).map((r) => r.node.id)).toEqual(["electronics", "books"]);
  });

  it("shows the children of expanded categories, parents first, with levels and positions", () => {
    const rows = visibleRows(tree(), new Set(["electronics", "mobiles"]));
    expect(rows.map((r) => [r.node.id, r.level, r.posInSet, r.setSize])).toEqual([
      ["electronics", 1, 1, 2],
      ["mobiles", 2, 1, 2],
      ["android", 3, 1, 1],
      ["laptops", 2, 2, 2],
      ["books", 1, 2, 2],
    ]);
  });

  it("does not show the children of a collapsed category even when a deeper one is marked expanded", () => {
    expect(visibleRows(tree(), new Set(["mobiles"])).map((r) => r.node.id)).toEqual(["electronics", "books"]);
  });

  it("marks everything below an inactive category as hidden by its parent", () => {
    const t = [node("a", [node("b", [node("c")])], { isActive: false })];
    const rows = visibleRows(t, new Set(["a", "b"]));
    expect(rows.map((r) => [r.node.id, r.hiddenByParent])).toEqual([
      ["a", false],
      ["b", true],
      ["c", true],
    ]);
  });

  it("handles a chain of 200 levels (no depth limit)", () => {
    let deepest = node("n200");
    for (let i = 199; i >= 1; i--) deepest = node(`n${i}`, [deepest]);
    const all = allBranchIds([deepest]);
    const rows = visibleRows([deepest], all);
    expect(rows).toHaveLength(200);
    expect(rows[199]).toMatchObject({ level: 200 });
    expect(rows[199].node.id).toBe("n200");
  });
});

describe("expanded sets", () => {
  it("opens the top level by default and everything for expand all", () => {
    expect([...defaultExpanded(tree())].sort()).toEqual(["electronics"]);
    expect([...defaultExpanded(tree(), 2)].sort()).toEqual(["electronics", "mobiles"]);
    expect([...allBranchIds(tree())].sort()).toEqual(["electronics", "mobiles"]);
  });

  it("never lists a category without children", () => {
    expect(allBranchIds([node("solo")]).size).toBe(0);
  });
});

describe("pruneToMatches", () => {
  it("keeps the matches and the path to them, and opens that path", () => {
    const { nodes, expand } = pruneToMatches(tree(), new Set(["android"]));
    expect(nodes.map((n) => n.id)).toEqual(["electronics"]);
    expect(nodes[0].children.map((n) => n.id)).toEqual(["mobiles"]);
    expect(nodes[0].children[0].children.map((n) => n.id)).toEqual(["android"]);
    expect([...expand].sort()).toEqual(["electronics", "mobiles"]);
  });

  it("keeps a matching parent without its unrelated children and without opening it", () => {
    const { nodes, expand } = pruneToMatches(tree(), new Set(["mobiles"]));
    expect(nodes[0].children.map((n) => n.id)).toEqual(["mobiles"]);
    expect(nodes[0].children[0].children).toEqual([]);
    expect([...expand]).toEqual(["electronics"]);
  });

  it("keeps the counts the API sent", () => {
    const { nodes } = pruneToMatches(tree(), new Set(["android"]));
    expect(nodes[0].childCount).toBe(2);
  });

  it("returns nothing when nothing matches", () => {
    expect(pruneToMatches(tree(), new Set(["zzz"]))).toEqual({ nodes: [], expand: new Set() });
  });

  it("does not change the original tree", () => {
    const t = tree();
    pruneToMatches(t, new Set(["android"]));
    expect(countNodes(t)).toBe(5);
  });
});

describe("counting", () => {
  it("counts the categories in a tree and the matches among them", () => {
    expect(countNodes(tree())).toBe(5);
    const { nodes } = pruneToMatches(tree(), new Set(["android", "books"]));
    expect(countNodes(nodes)).toBe(4);
    expect(countMatching(nodes, new Set(["android", "books"]))).toBe(2);
  });
});

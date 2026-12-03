import { describe, expect, it } from "vitest";
import { categoryHref, findCategoryPath, normalizeCategoryTree, toCrumbs, type StorefrontCategory } from "@/lib/storefront/category-tree";
import { categoriesDocument, categoryDocument } from "@/lib/storefront/documents";
import { themeSettingDescriptors } from "@/lib/templates/registry/theme-settings";
import { themeSettingsSchema } from "@/lib/templates/engine/root-schema";
import { categoryNavigationEnabled } from "@/lib/templates/engine/theme-style";
import { themeToCssVars } from "@/lib/templates/engine/theme-css";

/**
 * Public category navigation: the pure tree helpers, the opt-in theme setting and the generated documents. The names below are
 * deliberately neutral and of different depths: nothing in the feature may depend on a particular store, vocabulary or level count.
 */

/** A raw API node (snake_case, as the public endpoint sends it). */
const raw = (slug: string, children: unknown[] = [], extra: Record<string, unknown> = {}) => ({
  id: `id-${slug}`,
  parent_id: null,
  name: slug.toUpperCase(),
  slug,
  description: null,
  image_path: null,
  display_order: 0,
  product_count: 0,
  depth: 1,
  children,
  ...extra,
});

/** A chain `level-1 › level-2 › ... › level-n`, n levels deep. */
const chain = (n: number): unknown[] => {
  let node: unknown = raw(`level-${n}`);
  for (let i = n - 1; i >= 1; i--) node = raw(`level-${i}`, [node]);
  return [node];
};

describe("normalizeCategoryTree", () => {
  it("keeps the API's nesting and order, at any depth, without relying on `depth`", () => {
    const tree = normalizeCategoryTree([raw("a", [raw("a1", [], { depth: 99 }), raw("a2")], { depth: 0 }), raw("b")]);
    expect(tree.map((c) => c.slug)).toEqual(["a", "b"]);
    expect(tree[0].children.map((c) => c.slug)).toEqual(["a1", "a2"]);
    const deep = normalizeCategoryTree(chain(12));
    let level = 0;
    for (let n: StorefrontCategory | undefined = deep[0]; n; n = n.children[0]) level++;
    expect(level).toBe(12);
  });

  it("keeps only public fields and gives missing optional ones a safe value", () => {
    const [c] = normalizeCategoryTree([{ id: "x", name: "X", slug: "x", product_count: "7", secret: "no" }]);
    expect(c).toEqual({ id: "x", name: "X", slug: "x", description: null, image_path: null, product_count: 0, children: [] });
  });

  it("drops malformed nodes (and what is under them) and repeated ids instead of failing the page", () => {
    const tree = normalizeCategoryTree([null, 3, { id: "no-slug", name: "N", children: [raw("orphan")] }, raw("ok", [raw("ok")]), raw("dup"), raw("dup")]);
    expect(tree.map((c) => c.slug)).toEqual(["ok", "dup"]);
    expect(tree[0].children).toEqual([]);
  });

  it("is an empty tree for anything that is not a list", () => {
    for (const value of [null, undefined, {}, "[]", 1]) expect(normalizeCategoryTree(value)).toEqual([]);
  });

  it("handles a very deep tree without overflowing the stack", () => {
    expect(findCategoryPath(normalizeCategoryTree(chain(3000)), "level-3000")).toHaveLength(3000);
  });
});

describe("findCategoryPath and the breadcrumb", () => {
  const tree = normalizeCategoryTree([raw("top", [raw("middle", [raw("leaf")]), raw("sibling")]), raw("other")]);

  it("is the path from the top level down to the category, ending with it", () => {
    expect(findCategoryPath(tree, "leaf")?.map((c) => c.slug)).toEqual(["top", "middle", "leaf"]);
    expect(findCategoryPath(tree, "top")?.map((c) => c.slug)).toEqual(["top"]);
    expect(toCrumbs(findCategoryPath(tree, "sibling")!)).toEqual([{ name: "TOP", slug: "top" }, { name: "SIBLING", slug: "sibling" }]);
  });

  it("is null for a category outside the visible tree, so no trail can point at a hidden page", () => {
    expect(findCategoryPath(tree, "hidden")).toBeNull();
    expect(findCategoryPath(tree, null)).toBeNull();
    expect(findCategoryPath(tree, "")).toBeNull();
    expect(findCategoryPath([], "top")).toBeNull();
  });

  it("links every category under /categories, encoded and rooted at the store's base path", () => {
    expect(categoryHref("a-b")).toBe("/categories/a-b");
    expect(categoryHref("a b/c")).toBe("/categories/a%20b%2Fc");
    expect(categoryHref("x", "/preview")).toBe("/preview/categories/x");
  });
});

describe("the categoryNavigation theme setting", () => {
  const theme = (layout: Record<string, unknown>) => ({ schemaVersion: 1, settings: { layout } });

  it("is one toggle in the existing layout group, off by default", () => {
    const d = themeSettingDescriptors.filter((x) => x.id === "categoryNavigation");
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ type: "toggle", group: "layout", default: false });
  });

  it("is stored as a boolean: the theme schema accepts true and false and refuses anything else", () => {
    expect(themeSettingsSchema.safeParse(theme({ categoryNavigation: true })).success).toBe(true);
    expect(themeSettingsSchema.safeParse(theme({ categoryNavigation: false })).success).toBe(true);
    expect(themeSettingsSchema.safeParse(theme({ categoryNavigation: "true" })).success).toBe(false);
    expect(themeSettingsSchema.safeParse(theme({})).success).toBe(true);
  });

  it("is on only for exactly true; every existing theme (no value) stays off", () => {
    expect(categoryNavigationEnabled(theme({ categoryNavigation: true }))).toBe(true);
    expect(categoryNavigationEnabled({ layout: { categoryNavigation: true } })).toBe(true);
    for (const off of [undefined, null, {}, theme({}), theme({ categoryNavigation: false }), theme({ categoryNavigation: "true" }), theme({ categoryNavigation: 1 })]) {
      expect(categoryNavigationEnabled(off)).toBe(false);
    }
  });

  it("is not a CSS value", () => {
    expect(themeToCssVars({ layout: { categoryNavigation: true } })).toBe(themeToCssVars({ layout: {} }));
  });
});

describe("category documents", () => {
  it("the index is the category browser alone", () => {
    const d = categoriesDocument();
    expect(d.order.map((id) => d.sections[id].type)).toEqual(["category-browser"]);
  });

  it("a category page is the browser followed by the store's own product grid, unless asked to leave the grid out", () => {
    const d = categoryDocument();
    expect(d.order.map((id) => d.sections[id].type)).toEqual(["category-browser", "product-grid"]);
    const branch = categoryDocument(false);
    expect(branch.order.map((id) => branch.sections[id].type)).toEqual(["category-browser"]);
  });

  it("carries no store data: names, pictures and links come from the page's resource", () => {
    expect(JSON.stringify(categoryDocument())).not.toMatch(/name|slug|image/);
  });
});

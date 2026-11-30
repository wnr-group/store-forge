import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/dashboard/categories",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string }) => h("img", { src: p.src, alt: p.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
// The server actions reach the API; the components only need them to exist.
vi.mock("@/app/(dashboard)/dashboard/categories/actions", () => ({ saveCategoryAction: vi.fn(), deleteCategoryAction: vi.fn(), setCategoryActiveAction: vi.fn() }));
vi.mock("@/app/(dashboard)/dashboard/uploads/actions", () => ({ requestUploadsAction: vi.fn() }));

import { blankCategory, CategoryForm } from "@/components/categories/category-form";
import { CategoryManager } from "@/components/categories/category-manager";
import { CategoryTree } from "@/components/categories/category-tree";
import { visibleRows, type CategoryTreeNode } from "@/lib/categories/tree";

const noop = () => {};
const node = (id: string, children: CategoryTreeNode[] = [], over: Partial<CategoryTreeNode> = {}): CategoryTreeNode => ({
  id,
  name: id,
  slug: `${id}-slug`,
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
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
/** The opening tag of every tree item (the menu buttons inside a row have their own aria-expanded and tabindex). */
const treeItems = (out: string) => out.match(/<div role="treeitem"[^>]*>/g) ?? [];

const actions = { onToggle: noop, onAddChild: noop, onEdit: noop, onDelete: noop, onToggleActive: noop };
const tree = (nodes: CategoryTreeNode[], expanded: string[], canManage = true, canDelete = true) =>
  html(createElement(CategoryTree, { rows: visibleRows(nodes, new Set(expanded)), expanded: new Set(expanded), canManage, canDelete, busyId: null, ...actions }));

describe("the category tree", () => {
  const five = node("Electronics", [node("Mobiles", [node("Android", [node("Samsung", [node("Galaxy")])])])]);

  it("is an accessible tree with one item per visible category, with its level and whether it is open", () => {
    const out = tree([five], ["Electronics", "Mobiles", "Android", "Samsung"]);
    expect(out).toContain('role="tree"');
    const items = treeItems(out);
    expect(items).toHaveLength(5);
    for (const level of [1, 2, 3, 4, 5]) expect(out).toContain(`aria-level="${level}"`);
    expect(items.filter((t) => t.includes('aria-expanded="true"'))).toHaveLength(4);
    // The leaf has no expanded state at all.
    expect(items[4]).not.toContain("aria-expanded");
    for (const name of ["Electronics", "Mobiles", "Android", "Samsung", "Galaxy"]) expect(out).toContain(name);
  });

  it("shows a collapsed category as closed and leaves its children out", () => {
    const out = tree([five], []);
    const items = treeItems(out);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('aria-expanded="false"');
    expect(out).not.toContain("Mobiles");
    expect(out).toContain('aria-label="Expand Electronics"');
  });

  it("puts only the first row in the Tab order", () => {
    const out = tree([node("a"), node("b"), node("c")], []);
    const items = treeItems(out);
    expect(items.map((t) => t.includes('tabindex="0"'))).toEqual([true, false, false]);
    expect(items.filter((t) => t.includes('tabindex="-1"'))).toHaveLength(2);
  });

  it("shows product counts, status and display order", () => {
    const out = tree([node("One", [], { productCount: 1, displayOrder: 7 }), node("Many", [], { productCount: 3, isActive: false })], []);
    expect(out).toContain("1 product");
    expect(out).toContain("3 products");
    expect(out).toContain("Inactive");
    expect(out).toContain("Active");
    expect(out).toContain(">7<");
  });

  it("says when a category is hidden because a category above it is inactive", () => {
    const out = tree([node("Off", [node("Child")], { isActive: false })], ["Off"]);
    expect(out).toContain("Hidden by parent");
    expect(out).toContain("Inactive");
  });

  it("has no depth limit: a very deep category is shown with its real level and a capped indent", () => {
    let deepest = node("L40");
    for (let i = 39; i >= 1; i--) deepest = node(`L${i}`, [deepest]);
    const expanded = Array.from({ length: 39 }, (_, i) => `L${i + 1}`);
    const out = tree([deepest], expanded);
    expect(treeItems(out)).toHaveLength(40);
    expect(out).toContain('aria-level="40"');
    expect(out).toContain("level 40");
    expect(out).toContain("padding-left:144px");
    expect(out).not.toContain("padding-left:624px");
  });

  it("offers an actions menu on every row, named after the category", () => {
    const out = tree([node("Books"), node("Toys")], [], false, false);
    expect(out).toContain('aria-label="Actions for Books"');
    expect(out).toContain('aria-label="Actions for Toys"');
  });
});

const manager = (over: Partial<React.ComponentProps<typeof CategoryManager>> = {}) =>
  html(
    createElement(CategoryManager, {
      nodes: [node("Electronics", [node("Mobiles")]), node("Books")],
      rows: [],
      q: "",
      focus: null,
      breadcrumb: [],
      focusMissing: false,
      matchCount: null,
      searchExpand: [],
      canManage: true,
      canDelete: true,
      ...over,
    }),
  );

describe("the categories page", () => {
  it("shows the tree with search, expand and collapse all, and Add category", () => {
    const out = manager();
    expect(out).toContain("Categories");
    expect(out).toContain('placeholder="Search categories"');
    expect(out).toContain("Expand all");
    expect(out).toContain("Collapse all");
    expect(out).toContain("Add category");
    expect(out).toContain("3 categories");
    // The first level is open by default.
    expect(out).toContain("Mobiles");
  });

  it("does not offer Add to a member who cannot manage the catalog", () => {
    expect(manager({ canManage: false, canDelete: false })).not.toContain("Add category");
  });

  it("explains an empty catalog and offers the first Add", () => {
    const out = manager({ nodes: [] });
    expect(out).toContain("No categories yet");
    expect(out.match(/Add category/g)).toHaveLength(1);
    expect(out).not.toContain('placeholder="Search categories"');
  });

  it("says when a search finds nothing, and how to clear it", () => {
    const out = manager({ nodes: [], q: "zzz" });
    expect(out).toContain("No categories match");
    expect(out).toContain("Clear search");
    expect(out).toContain('placeholder="Search categories"');
  });

  it("counts the matches of a search and opens the path to them", () => {
    const out = manager({ nodes: [node("Electronics", [node("Android")])], q: "and", matchCount: 1, searchExpand: ["Electronics"] });
    expect(out).toContain("1 category matches");
    expect(out).toContain("Android");
  });

  it("shows the path to the focused category and a way back", () => {
    const out = manager({ nodes: [node("Mobiles", [node("Android")])], focus: "m", breadcrumb: [{ id: "e", name: "Electronics" }, { id: "m", name: "Mobiles" }] });
    expect(out).toContain('aria-label="breadcrumb"');
    expect(out).toContain("All categories");
    expect(out).toContain('href="/dashboard/categories?focus=e"');
    expect(out).toContain("Android");
  });

  it("says so when the focused category no longer exists", () => {
    const out = manager({ nodes: [], focus: "gone", focusMissing: true });
    expect(out).toContain("That category no longer exists");
    expect(out).toContain('href="/dashboard/categories"');
  });
});

describe("the category form", () => {
  const rows = [
    { id: "e", name: "Electronics", parentId: null },
    { id: "m", name: "Mobiles", parentId: "e" },
    { id: "a", name: "Android", parentId: "m" },
    { id: "l", name: "Laptops", parentId: "e" },
  ];
  const draft = (over: object) => ({ ...blankCategory, ...over });
  const form = (initial: ReturnType<typeof draft>) => html(createElement(CategoryForm, { initial, rows, onSaved: noop, onCancel: noop }));

  it("has every field of the specification when creating", () => {
    const out = form(draft({ name: "Android phones" }));
    for (const id of ["cat-name", "cat-parent", "cat-slug", "cat-desc", "cat-order", "cat-active"]) expect(out).toContain(`id="${id}"`);
    expect(out).toContain('aria-label="Category image"');
    expect(out).toContain("Drag an image here");
    expect(out).toContain("None (top level)");
    expect(out).toMatch(/>\s*Save</);
    expect(out).toMatch(/>Cancel</);
  });

  it("suggests the slug from the name while creating, and leaves it optional", () => {
    const out = form(draft({ name: "Android Phones & Co" }));
    expect(out).toContain('placeholder="android-phones-co"');
    expect(out).toContain("Leave blank to use the suggestion");
    // Only the name is required; the slug says it is optional.
    expect(out.match(/\(required\)/g)).toHaveLength(1);
  });

  it("makes the slug required when editing, and shows what is saved: order, status, parent path and image", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    const out = form(draft({ id: "a", name: "Android", slug: "android", parentId: "m", displayOrder: 4, isActive: false, imagePath: "t1/categories/a/pic.png" }));
    vi.unstubAllEnvs();
    // The name and, now, the slug.
    expect(out.match(/\(required\)/g)).toHaveLength(2);
    expect(out).toContain('value="android"');
    expect(out).toContain('value="4"');
    expect(out).toContain("Inactive");
    expect(out).toContain("Electronics › Mobiles");
    expect(out).toContain("/storage/v1/object/public/products/t1/categories/a/pic.png");
    // A suggestion only makes sense for a new category.
    expect(out).not.toContain('placeholder="android"');
  });

  it("shows the parent selector as a combobox that names the chosen category by its complete path", () => {
    const out = form(draft({ parentId: "a" }));
    const trigger = out.match(/<button[^>]*id="cat-parent"[^>]*>/)?.[0] ?? "";
    expect(trigger).toContain('role="combobox"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(out).toContain("Electronics › Mobiles › Android");
  });

  it("starts a new category active, with order 0 and no image", () => {
    const out = form(draft({}));
    expect(out).toContain('value="0"');
    expect(out).toContain(">Active<");
    expect(out).not.toContain("<img");
  });
});

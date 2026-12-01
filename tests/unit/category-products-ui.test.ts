import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/dashboard/categories/c1",
  useSearchParams: () => new URLSearchParams(search.value),
}));
vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string }) => h("img", { src: p.src, alt: p.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("@/app/(dashboard)/dashboard/categories/actions", () => ({
  saveCategoryAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
  setCategoryActiveAction: vi.fn(),
  searchProductsToAddAction: vi.fn(),
  addProductsToCategoryAction: vi.fn(),
  addProductsToCategoriesAction: vi.fn(),
  removeProductsFromCategoryAction: vi.fn(),
}));
vi.mock("@/app/(dashboard)/dashboard/uploads/actions", () => ({ requestUploadsAction: vi.fn() }));

import { AddProductsButton } from "@/components/categories/add-products-dialog";
import { CategoryDetailHeader } from "@/components/categories/category-detail-header";
import { CategoryProductFilters } from "@/components/categories/category-product-filters";
import { CategoryProductTable } from "@/components/categories/category-product-table";
import { CategoryTree } from "@/components/categories/category-tree";
import { visibleRows, type CategoryTreeNode } from "@/lib/categories/tree";
import type { CategoryProductRow } from "@/services/category.service";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const noop = () => {};

const product = (id: string, name: string, over: Partial<CategoryProductRow> = {}): CategoryProductRow => ({
  id,
  name,
  slug: id,
  sku: `${id.toUpperCase()}-SKU`,
  status: "active",
  priceMinor: 150000,
  hasVariants: false,
  variantCount: 0,
  trackInventory: true,
  stock: 20,
  lowStockThreshold: 5,
  categoryName: null,
  imagePath: null,
  updatedAt: new Date("2026-01-02"),
  createdAt: new Date("2026-01-01"),
  isDirect: true,
  ...over,
});

const table = (rows: CategoryProductRow[], canManage = true) =>
  html(createElement(CategoryProductTable, { rows, categoryId: "c1", categoryName: "Mobiles", currency: "INR", canManage, categories: [{ id: "c1", name: "Mobiles", parentId: null }] }));

describe("the products table of a category", () => {
  const rows = [product("p1", "Pixel Phone"), product("p2", "Gaming Laptop", { isDirect: false, stock: 3 }), product("p3", "Old Phone", { stock: 0, status: "draft", sku: null })];

  it("lists each product once as a table row and a card, linked to the product", () => {
    const out = table(rows);
    for (const name of ["Pixel Phone", "Gaming Laptop", "Old Phone"]) expect(out.match(new RegExp(name, "g"))!.length).toBeGreaterThanOrEqual(2);
    expect(out).toContain('href="/dashboard/products/p1"');
    expect(out).toContain("P1-SKU");
    expect(out).toContain("No SKU");
  });

  it("says which products are in the category itself and which are there only through a subcategory", () => {
    const out = table(rows);
    expect(out.match(/In this category</g)!.length).toBeGreaterThanOrEqual(2);
    expect(out).toContain("From a subcategory");
  });

  it("shows the price, the stock state and the status", () => {
    const out = table(rows);
    expect(out).toContain("₹1,500.00");
    expect(out).toContain("20 in stock");
    expect(out).toContain("Low · 3");
    expect(out).toContain("Out of stock");
    expect(out).toContain("Draft");
  });

  it("gives members who can edit checkboxes and an actions menu for every product", () => {
    const out = table(rows);
    expect(out).toContain('aria-label="Select all products on this page"');
    for (const name of ["Pixel Phone", "Gaming Laptop", "Old Phone"]) {
      expect(out).toContain(`aria-label="Select ${name}"`);
      expect(out).toContain(`aria-label="Actions for ${name}"`);
    }
  });

  it("leaves a member who cannot edit with the list only: no checkboxes, no bulk bar", () => {
    const out = table(rows, false);
    expect(out).not.toContain("Select all products");
    expect(out).not.toContain('aria-label="Select Pixel Phone"');
    expect(out).not.toContain("Bulk actions");
    expect(out).toContain('aria-label="Actions for Pixel Phone"');
  });

  it("starts with nothing selected, so no bulk bar", () => {
    expect(table(rows)).not.toContain('aria-label="Bulk actions"');
  });
});

describe("the top of a category page", () => {
  const category = { id: "c1", name: "Android", slug: "android", description: "Phones that run Android", parentId: "m", imagePath: null, displayOrder: 0, isActive: true };
  const header = (over: object = {}, canManage = true, canDelete = canManage) => html(createElement(CategoryDetailHeader, { category: { ...category, ...over }, rows: [], canManage, canDelete }));

  it("shows the name, handle, status and description", () => {
    const out = header();
    expect(out).toContain("Android");
    expect(out).toContain("/android");
    expect(out).toContain("Active");
    expect(out).toContain("Phones that run Android");
    expect(header({ isActive: false })).toContain("Inactive");
  });

  it("offers Edit category and Add subcategory to members who can edit, and neither to anyone else", () => {
    const manager = header();
    expect(manager).toContain("Edit category");
    expect(manager).toContain("Add subcategory");
    const viewer = header({}, false);
    expect(viewer).not.toContain("Edit category");
    expect(viewer).not.toContain("Add subcategory");
    expect(viewer).toContain("Android");
  });

  it("offers Delete category only to members who can delete, apart from being able to edit", () => {
    expect(header()).toContain("Delete category");
    expect(header({}, true, false)).not.toContain("Delete category");
    expect(header({}, true, false)).toContain("Edit category");
    expect(header({}, false, true)).toContain("Delete category");
    expect(header({}, false, true)).not.toContain("Edit category");
    expect(header({}, false, false)).not.toContain("Delete category");
  });

  it("shows the picture when there is one", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    const out = header({ imagePath: "t1/categories/c1/pic.png" });
    vi.unstubAllEnvs();
    expect(out).toContain("/storage/v1/object/public/products/t1/categories/c1/pic.png");
  });
});

describe("the extra filters", () => {
  it("has SKU, a lowest and a highest price, and the subcategory switch, taking their values from the address", () => {
    search.value = "sku=PX&min=10&max=99.5&sub=1";
    const out = html(createElement(CategoryProductFilters, { currency: "INR" }));
    expect(out).toContain('aria-label="Search by SKU"');
    expect(out).toContain('value="PX"');
    expect(out).toContain('aria-label="Lowest price (INR)"');
    expect(out).toContain('value="10"');
    expect(out).toContain('aria-label="Highest price (INR)"');
    expect(out).toContain('value="99.5"');
    expect(out).toContain("Include products from subcategories");
    expect(out).toMatch(/role="switch"[^>]*aria-checked="true"|aria-checked="true"[^>]*role="switch"/);
  });

  it("starts with the switch off and the boxes empty", () => {
    search.value = "";
    const out = html(createElement(CategoryProductFilters, { currency: "INR" }));
    expect(out).toMatch(/role="switch"[^>]*aria-checked="false"|aria-checked="false"[^>]*role="switch"/);
    expect(out).not.toContain('value="PX"');
  });
});

describe("adding products and the tree's link to the page", () => {
  it("has an Add products button, and no dialog until it is pressed", () => {
    const out = html(createElement(AddProductsButton, { categoryId: "c1", categoryName: "Mobiles", currency: "INR" }));
    expect(out).toContain("Add products");
    expect(out).not.toContain("Search products to add");
  });

  it("links each category name in the tree to its page", () => {
    const node = (id: string, name: string): CategoryTreeNode => ({ id, name, slug: id, description: null, parentId: null, imagePath: null, displayOrder: 0, isActive: true, depth: 1, productCount: 0, childCount: 0, children: [] });
    const nodes = [node("a1", "Books"), node("b2", "Toys")];
    const out = html(createElement(CategoryTree, { rows: visibleRows(nodes, new Set<string>()), expanded: new Set<string>(), canManage: true, canDelete: true, busyId: null, onToggle: noop, onAddChild: noop, onEdit: noop, onDelete: noop, onToggleActive: noop }));
    expect(out).toContain('href="/dashboard/categories/a1"');
    expect(out).toContain('href="/dashboard/categories/b2"');
  });
});

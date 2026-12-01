import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(dashboard)/dashboard/categories/actions", () => ({ deleteCategoryAction: vi.fn(), getCategoryDependenciesAction: vi.fn() }));

import { DeletionChoices } from "@/components/categories/delete-category-dialog";
import { EMPTY_CHOICE, type DeletionChoice } from "@/lib/categories/deletion";

const rows = [
  { id: "a", name: "Electronics", parentId: null, isActive: true, displayOrder: 0 },
  { id: "b", name: "Mobiles", parentId: "a", isActive: true, displayOrder: 0 },
];
const category = { id: "b", name: "Mobiles" };
const html = (deps: { childCount: number; productCount: number; uncategorisedIfRemoved: number }, choice: DeletionChoice = EMPTY_CHOICE) =>
  renderToStaticMarkup(createElement(DeletionChoices, { category, rows, deps, choice, onChange: () => undefined }));

describe("the delete dialog's questions", () => {
  it("asks nothing for an empty category", () => {
    expect(html({ childCount: 0, productCount: 0, uncategorisedIfRemoved: 0 })).toBe("");
  });

  it("asks only about the subcategories when there are no products", () => {
    const out = html({ childCount: 2, productCount: 0, uncategorisedIfRemoved: 0 });
    expect(out).toContain("2 subcategories");
    expect(out).toContain("Move to the top level");
    expect(out).toContain("Move into another category");
    expect(out).not.toContain("Only take them out");
  });

  it("asks only about the products when there are no subcategories, and warns about those left without a category", () => {
    const out = html({ childCount: 0, productCount: 3, uncategorisedIfRemoved: 2 });
    expect(out).toContain("3 products");
    expect(out).toContain("Only take them out of this category");
    expect(out).toContain("2 products are in no other category and would have none.");
    expect(out).not.toContain("Move to the top level");
  });

  it("says when every product is in another category too", () => {
    expect(html({ childCount: 0, productCount: 1, uncategorisedIfRemoved: 0 })).toContain("They are all in other categories too.");
  });

  it("selects nothing for the admin", () => {
    const out = html({ childCount: 1, productCount: 1, uncategorisedIfRemoved: 0 });
    expect(out).not.toMatch(/checked/);
  });

  it("shows the category picker only once 'another category' is chosen", () => {
    const deps = { childCount: 1, productCount: 1, uncategorisedIfRemoved: 0 };
    expect(html(deps)).not.toContain("delete-children-target");
    expect(html(deps, { ...EMPTY_CHOICE, children: "category" })).toContain("delete-children-target");
    expect(html(deps, { ...EMPTY_CHOICE, products: "category" })).toContain("delete-products-target");
    expect(html(deps, { ...EMPTY_CHOICE, products: "none" })).not.toContain("delete-products-target");
  });
});

import { descendantIds, type CategoryNode } from "@/lib/categories/hierarchy";

/**
 * The choices of the delete-category dialog, as pure functions (no React, no I/O). A category with subcategories or products
 * cannot just be deleted: the admin says where each kind of content goes, and only then is the Delete button available.
 */

/** What the API reports about a category before it is deleted. */
export type Dependencies = { childCount: number; productCount: number; uncategorisedIfRemoved: number };

/** One answer per kind of content. `""` is "not chosen yet": nothing is ever chosen for the admin. */
export type DeletionChoice = {
  children: "" | "root" | "category";
  childrenTarget: string;
  products: "" | "none" | "category";
  productsTarget: string;
};

export const EMPTY_CHOICE: DeletionChoice = { children: "", childrenTarget: "", products: "", productsTarget: "" };

export const needsChildrenChoice = (d: Dependencies) => d.childCount > 0;
export const needsProductsChoice = (d: Dependencies) => d.productCount > 0;
export const isEmpty = (d: Dependencies) => !needsChildrenChoice(d) && !needsProductsChoice(d);

/** True when every kind of content the category has is answered (and a chosen "another category" names one). */
export function isReady(d: Dependencies, c: DeletionChoice): boolean {
  const childrenOk = !needsChildrenChoice(d) || c.children === "root" || (c.children === "category" && c.childrenTarget !== "");
  const productsOk = !needsProductsChoice(d) || c.products === "none" || (c.products === "category" && c.productsTarget !== "");
  return childrenOk && productsOk;
}

/** The query of `DELETE /categories/:id`: only the answers that are needed, in the API's words. */
export function toDeleteChoice(d: Dependencies, c: DeletionChoice): { childrenTo?: string; productsTo?: string } {
  const out: { childrenTo?: string; productsTo?: string } = {};
  if (needsChildrenChoice(d)) out.childrenTo = c.children === "category" ? c.childrenTarget : "root";
  if (needsProductsChoice(d)) out.productsTo = c.products === "category" ? c.productsTarget : "none";
  return out;
}

/** Where the subcategories cannot go: the category itself and everything inside it (that would be a loop). */
export function childrenExcluded(rows: CategoryNode[], id: string): Set<string> {
  return new Set([id, ...descendantIds(rows, id)]);
}

/** Where the products cannot go: the category being deleted. Anything inside it is fine, because its subcategories are moved out. */
export const productsExcluded = (id: string): Set<string> => new Set([id]);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One sentence that says exactly what the Delete button will do. Empty until every needed choice is made. */
export function summarize(name: string, d: Dependencies, c: DeletionChoice, label: (id: string) => string): string {
  if (!isReady(d, c)) return "";
  const parts = [`"${name}" will be deleted.`];
  if (needsChildrenChoice(d)) {
    const where = c.children === "root" ? "the top level" : `"${label(c.childrenTarget)}"`;
    parts.push(`Its ${plural(d.childCount, "subcategory", "subcategories")} (with everything inside ${d.childCount === 1 ? "it" : "them"}) will move to ${where}.`);
  }
  if (needsProductsChoice(d)) {
    const products = plural(d.productCount, "product", "products");
    if (c.products === "category") parts.push(`Its ${products} will be moved to "${label(c.productsTarget)}".`);
    else {
      parts.push(`Its ${products} will only be taken out of it and stay in their other categories.`);
      if (d.uncategorisedIfRemoved > 0) parts.push(`${plural(d.uncategorisedIfRemoved, "product", "products")} will have no category.`);
    }
  }
  return parts.join(" ");
}

/** The toast after a successful delete. */
export function describeResult(r: { movedChildren: number; movedProducts: number; detachedProducts: number; uncategorisedProducts: number }): string {
  const parts: string[] = [];
  if (r.movedChildren > 0) parts.push(`${plural(r.movedChildren, "subcategory", "subcategories")} moved`);
  if (r.movedProducts > 0) parts.push(`${plural(r.movedProducts, "product", "products")} moved`);
  if (r.detachedProducts > 0) parts.push(`${plural(r.detachedProducts, "product", "products")} taken out`);
  return parts.length ? `Category deleted. ${parts.join(", ")}.` : "Category deleted";
}

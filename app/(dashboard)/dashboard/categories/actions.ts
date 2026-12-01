"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ROUTES } from "@/config/app";
import { run } from "@/lib/actions/run";
import { categoryInputSchema } from "@/lib/validations/catalog";
import { parseInput } from "@/lib/validations/parse";
import { orderCategories } from "@/lib/categories/hierarchy";
import { createCategory, deleteCategory, getCategoryDependencies, listCategories, normalize, setCategoryActive, updateCategory } from "@/services/category.service";
import { changeProductsCategories } from "@/services/product-category.service";
import { findProductsToAdd } from "@/services/product.service";
import { invalidateStorefront } from "@/lib/storefront/cache";

const refresh = async () => {
  revalidatePath(ROUTES.categories);
  revalidatePath(ROUTES.products);
  // What a shopper sees changed: drop this store's cached storefront data.
  await invalidateStorefront();
};

/** `id` is client-generated for a new category, so its image can be uploaded under its folder first. */
export async function saveCategoryAction(mode: unknown, id: unknown, input: unknown) {
  return run(async () => {
    const categoryId = parseInput(z.uuid(), id);
    const values = normalize(parseInput(categoryInputSchema, input));
    if (parseInput(z.enum(["create", "edit"]), mode) === "create") await createCategory(values, categoryId);
    else await updateCategory(categoryId, values);
    await refresh();
    return { id: categoryId };
  });
}

/** Switches a category on or off (the row menu of the Categories page). */
export async function setCategoryActiveAction(id: unknown, isActive: unknown) {
  return run(async () => {
    await setCategoryActive(parseInput(z.uuid(), id), parseInput(z.boolean(), isActive));
    await refresh();
  });
}

/** What a category still holds, for the delete dialog (read-only). */
export async function getCategoryDependenciesAction(id: unknown) {
  return run(async () => getCategoryDependencies(parseInput(z.uuid(), id)));
}

/** Where the contents of a category go when it is deleted: the top level or a category for its subcategories, and nowhere (`none`) or a category for its products. */
const deleteChoiceSchema = z.object({
  childrenTo: z.union([z.literal("root"), z.uuid()]).optional(),
  productsTo: z.union([z.literal("none"), z.uuid()]).optional(),
});

/**
 * Deletes a category, together with moving its contents where `choice` says: all of it happens in one API request and one
 * transaction, so it either completes or changes nothing. Without a choice for something the category still holds, the API
 * refuses and says what is left.
 */
export async function deleteCategoryAction(id: unknown, choice?: unknown) {
  return run(async () => {
    const result = await deleteCategory(parseInput(z.uuid(), id), parseInput(deleteChoiceSchema, choice ?? {}));
    await refresh();
    return result;
  });
}

/** Every category with its parent, for the parent picker of the category form. */
export async function listCategoryRowsAction() {
  return run(async () => (await listCategories()).map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, isActive: c.isActive, displayOrder: c.displayOrder })));
}

/** The store's categories as a flat, indented list for a picker (a parent before its children). */
export async function listCategoryChoicesAction() {
  return run(async () => orderCategories(await listCategories()).map((c) => ({ id: c.id, label: c.label })));
}

// --- The products of a category (the details page) ---------------------------------------------------------------------------

const productIdsSchema = z.array(z.uuid()).min(1, "Choose at least one product.").max(100, "At most 100 products at a time.");
const categoryIdsSchema = z.array(z.uuid()).min(1, "Choose at least one category.").max(50, "At most 50 categories at a time.");

/** What the add-products list shows for each product (the picture, the name and what tells products apart). */
export type ProductToAdd = { id: string; name: string; sku: string | null; status: "active" | "draft"; priceMinor: number; hasVariants: boolean; imagePath: string | null };

/** Products that match `search` and are not in the category yet: what the "Add products" dialog lists, one page by name. */
export async function searchProductsToAddAction(categoryId: unknown, search: unknown) {
  return run<ProductToAdd[]>(async () => {
    const id = parseInput(z.uuid(), categoryId);
    const text = parseInput(z.string().trim().max(100), search ?? "");
    return (await findProductsToAdd(id, text)).map((p) => ({ id: p.id, name: p.name, sku: p.sku, status: p.status, priceMinor: p.priceMinor, hasVariants: p.hasVariants, imagePath: p.imagePath }));
  });
}

const refreshProducts = async (categoryIds: string[]) => {
  await refresh();
  for (const id of categoryIds) revalidatePath(`${ROUTES.categories}/${id}`);
};

/** What a change of categories did, in the words of the toast: how many products changed and how many assignments were added or removed. */
type ChangeResult = { updated: number; added: number; removed: number; matched: number };

async function change(productIds: unknown, categoryIds: unknown, mode: "add" | "remove"): Promise<ChangeResult> {
  const products = parseInput(productIdsSchema, productIds);
  const categories = parseInput(categoryIdsSchema, categoryIds);
  const r = await changeProductsCategories({ productIds: products, categoryIds: categories, mode });
  await refreshProducts(categories);
  return { updated: r.updatedProducts, added: r.assignmentsAdded, removed: r.assignmentsRemoved, matched: r.matchedProducts };
}

/** Puts products in this category and keeps whatever else they are in. Products that are already in it are left as they are. */
export async function addProductsToCategoryAction(categoryId: unknown, productIds: unknown) {
  return run(() => change(productIds, [parseInput(z.uuid(), categoryId)], "add"));
}

/** Puts the same products in more categories (and keeps what they are in). All or nothing. */
export async function addProductsToCategoriesAction(productIds: unknown, categoryIds: unknown) {
  return run(() => change(productIds, categoryIds, "add"));
}

/** Takes products out of this category and keeps their other categories. All or nothing, and safe to repeat. */
export async function removeProductsFromCategoryAction(categoryId: unknown, productIds: unknown) {
  return run(() => change(productIds, [parseInput(z.uuid(), categoryId)], "remove"));
}

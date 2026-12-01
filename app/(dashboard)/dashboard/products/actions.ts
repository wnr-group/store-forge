"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ROUTES } from "@/config/app";
import { run } from "@/lib/actions/run";
import { idsSchema, productCategoriesSchema, productInputSchema, productStatusSchema } from "@/lib/validations/catalog";
import { parseInput } from "@/lib/validations/parse";
import { setProductCategories } from "@/services/product-category.service";
import { buildQuickEditPayload, createProduct, deleteProducts, duplicateProduct, getProductForQuickEdit, readQuickEdit, setProductsStatus, updateProduct } from "@/services/product.service";
import { invalidateStorefront } from "@/lib/storefront/cache";

const refresh = async () => {
  revalidatePath(ROUTES.products);
  revalidatePath(ROUTES.dashboard);
  revalidatePath(ROUTES.inventory);
  // What a shopper sees changed: drop this store's cached storefront data.
  await invalidateStorefront();
};

export async function createProductAction(input: unknown) {
  return run(async () => {
    const values = parseInput(productInputSchema, input);
    const result = await createProduct(values);
    await refresh();
    return result;
  });
}

export async function updateProductAction(input: unknown) {
  return run(async () => {
    const values = parseInput(productInputSchema, input);
    const result = await updateProduct(values);
    await refresh();
    revalidatePath(`${ROUTES.products}/${values.id}`);
    return result;
  });
}

/**
 * Saves which categories a product is in, apart from the product's own fields: the whole set, and which one is the main category.
 * Repeating it with the same input changes nothing, so a failed attempt can simply be retried.
 */
export async function setProductCategoriesAction(productId: unknown, input: unknown) {
  return run(async () => {
    const id = parseInput(z.uuid(), productId);
    const values = parseInput(productCategoriesSchema, input);
    const assigned = await setProductCategories(id, values);
    await refresh();
    revalidatePath(`${ROUTES.products}/${id}`);
    revalidatePath(ROUTES.categories);
    return { count: assigned.length };
  });
}

export async function deleteProductsAction(ids: unknown) {
  return run(async () => {
    const count = await deleteProducts(parseInput(idsSchema, ids));
    await refresh();
    return { count };
  });
}

export async function setProductsStatusAction(ids: unknown, status: unknown) {
  return run(async () => {
    const count = await setProductsStatus(parseInput(idsSchema, ids), parseInput(productStatusSchema, status));
    await refresh();
    return { count };
  });
}

export async function duplicateProductAction(id: unknown) {
  return run(async () => {
    const result = await duplicateProduct(parseInput(z.uuid(), id));
    await refresh();
    return result;
  });
}

/** A product by id, as the editor shows it on a card: used right after one is added from the editor. */
export async function readQuickEditAction(id: unknown) {
  return run(async () => readQuickEdit(parseInput(z.uuid(), id)));
}

const quickLookupSchema = z.object({ slug: z.string().min(1).max(200), name: z.string().max(300) });

/** The product behind a card in the theme editor, with the few fields the card shows. */
export async function getProductQuickEditAction(input: unknown) {
  return run(async () => {
    const v = parseInput(quickLookupSchema, input);
    return getProductForQuickEdit(v.slug, v.name);
  });
}

const quickEditSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  shortDescription: z.string(),
  price: z.string(),
  compareAtPrice: z.string(),
  imagePath: z.string().max(300).nullable(),
});

/**
 * Saves the name, short description, price and main picture of one product from the theme editor. The rest of the product is sent
 * back unchanged and the whole product goes through the same schema and update as the product page.
 */
export async function quickEditProductAction(input: unknown) {
  return run(async () => {
    const v = parseInput(quickEditSchema, input);
    const values = parseInput(productInputSchema, await buildQuickEditPayload(v));
    await updateProduct(values);
    await refresh();
    revalidatePath(`${ROUTES.products}/${v.id}`);
    return readQuickEdit(v.id);
  });
}

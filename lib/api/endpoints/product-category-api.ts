import "server-only";
import { apiRequest } from "@/lib/api/client";

/** `GET/PUT /products/:id/categories` of the StoreForge API: the categories a product is in, main one first. */
export type ProductCategoryApi = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  /** True for the product's main category. */
  isPrimary: boolean;
  /** The complete path, top-level category first, ending with this category. */
  path: { id: string; name: string; slug: string }[];
  /** "Electronics › Mobiles › Android". */
  pathLabel: string;
};

export type BulkProductCategoriesApiInput = { productIds: string[]; categoryIds: string[]; mode: "add" | "replace" | "remove" };
export type BulkProductCategoriesApiResult = { mode: string; matchedProducts: number; updatedProducts: number; assignmentsAdded: number; assignmentsRemoved: number };

export type SetProductCategoriesApiInput = { categoryIds: string[]; primaryCategoryId?: string | null };

export const getProductCategoriesApi = async (organizationId: string, productId: string) =>
  (await apiRequest<ProductCategoryApi[]>(`/products/${productId}/categories`, { organizationId })).data;

/** Replaces the whole set in one transaction (the same input twice changes nothing), and answers with the new list. */
export const setProductCategoriesApi = async (organizationId: string, productId: string, input: SetProductCategoriesApiInput) =>
  (await apiRequest<ProductCategoryApi[]>(`/products/${productId}/categories`, { method: "PUT", json: input, organizationId })).data;

/** The same categories for many products, all or nothing: `add` keeps what they have, `remove` takes them out of these categories only. */
export const bulkProductCategoriesApi = async (organizationId: string, input: BulkProductCategoriesApiInput) =>
  (await apiRequest<BulkProductCategoriesApiResult>("/products/bulk-categories", { method: "POST", json: input, organizationId })).data;

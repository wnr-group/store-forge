import "server-only";
import { apiRequest, type PageMeta } from "@/lib/api/client";
import type { ProductListItemApi } from "@/lib/api/endpoints/product-api";
import type { CategoryProductsApiQuery } from "@/lib/categories/products-query";
import type { CategoryTreeNode } from "@/lib/categories/tree";

/** `GET/POST/PATCH/DELETE /categories` of the StoreForge API. Dates arrive as ISO strings. */
export type CategoryApi = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  parentName: string | null;
  /** Products in the category (not counting its subcategories). */
  productCount: number;
  /** Categories directly inside this one. */
  childCount: number;
  imagePath: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CategoryApiInput = {
  /** Chosen by the client for a new category, so its image can be uploaded under `{tenant}/categories/{id}/` first. */
  id?: string;
  name: string;
  slug?: string;
  description?: string | null;
  parentId?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  imagePath?: string | null;
};

/** `GET /categories/:id/ancestors`: the path from the top-level category down (root first). */
export type CategoryAncestorApi = { id: string; name: string; slug: string; depth: number };

export const listCategoriesApi = async (organizationId: string, query: { search?: string } = {}) =>
  (await apiRequest<CategoryApi[]>("/categories", { organizationId, query })).data;

/** The whole tree, or only the subtree of `rootId`. Nested, siblings by display order then name, any depth. */
export const getCategoryTreeApi = async (organizationId: string, query: { rootId?: string } = {}) =>
  (await apiRequest<CategoryTreeNode[]>("/categories/tree", { organizationId, query })).data;

export const getCategoryAncestorsApi = async (organizationId: string, id: string, includeSelf: boolean) =>
  (await apiRequest<CategoryAncestorApi[]>(`/categories/${id}/ancestors`, { organizationId, query: { includeSelf } })).data;

/** A row of `GET /categories/:id/products`: a product-list row, and whether the product is in this category itself. */
export type CategoryProductApi = ProductListItemApi & { isDirect: boolean };

/** One page of the products of a category; `meta` also carries `directCount` and `totalCount`. */
export async function listCategoryProductsApi(organizationId: string, id: string, query: CategoryProductsApiQuery): Promise<{ items: CategoryProductApi[]; meta: PageMeta }> {
  const { data, meta } = await apiRequest<CategoryProductApi[]>(`/categories/${id}/products`, { organizationId, query });
  return { items: data, meta: meta ?? { page: query.page, limit: query.limit, total: data.length, totalPages: 1 } };
}

export const getCategoryApi = async (organizationId: string, id: string) =>
  (await apiRequest<CategoryApi>(`/categories/${id}`, { organizationId })).data;

export const createCategoryApi = async (organizationId: string, input: CategoryApiInput) =>
  (await apiRequest<CategoryApi>("/categories", { method: "POST", json: input, organizationId })).data;

/** PATCH: only the fields that are sent change. */
export const updateCategoryApi = async (organizationId: string, id: string, input: Partial<CategoryApiInput>) =>
  (await apiRequest<CategoryApi>(`/categories/${id}`, { method: "PATCH", json: input, organizationId })).data;

/** `GET /categories/:id/dependencies`: what depends on a category before it is deleted. */
export type CategoryDependenciesApi = { childCount: number; productCount: number; uncategorisedIfRemoved: number };

export const getCategoryDependenciesApi = async (organizationId: string, id: string) =>
  (await apiRequest<CategoryDependenciesApi>(`/categories/${id}/dependencies`, { organizationId })).data;

/** Where the contents of a deleted category go: `childrenTo` is `root` or a category id, `productsTo` is `none` or a category id. */
export type DeleteCategoryChoiceApi = { childrenTo?: string; productsTo?: string };
export type DeleteCategoryResultApi = { movedChildren: number; movedProducts: number; detachedProducts: number; uncategorisedProducts: number };

/** One request, one transaction in the API: the contents are moved and the category is deleted together, or nothing changes. */
export const deleteCategoryApi = async (organizationId: string, id: string, choice: DeleteCategoryChoiceApi = {}) =>
  (await apiRequest<DeleteCategoryResultApi>(`/categories/${id}`, { method: "DELETE", organizationId, query: choice })).data;

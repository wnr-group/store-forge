import "server-only";
import type { Category } from "@/lib/domain/entities";
import {
  createCategoryApi,
  deleteCategoryApi,
  getCategoryDependenciesApi,
  getCategoryAncestorsApi,
  getCategoryApi,
  getCategoryTreeApi,
  listCategoriesApi,
  listCategoryProductsApi,
  updateCategoryApi,
  type CategoryAncestorApi,
  type CategoryApi,
  type CategoryDependenciesApi,
  type DeleteCategoryChoiceApi,
  type DeleteCategoryResultApi,
} from "@/lib/api/endpoints/category-api";
import type { CategoryProductsView } from "@/lib/categories/products-query";
import { PAGE_SIZE, toCategoryProductsApiQuery } from "@/lib/categories/products-query";
import type { CategoryTreeNode } from "@/lib/categories/tree";
import { toListRow, type Paged, type ProductRow } from "@/services/product.service";
import { AppError } from "@/lib/errors";
import { requireActiveTenant } from "@/lib/tenant/context";

/** Categories, served by the StoreForge API (`/categories`). The API owns the rules (cycle check, slugs, ordering, deletion). */
export type CategoryRow = Category & { productCount: number; childCount: number; parentName: string | null };

const toRow = (c: CategoryApi, tenantId: string): CategoryRow => ({ ...c, tenantId, createdAt: new Date(c.createdAt), updatedAt: new Date(c.updatedAt) });

export async function listCategories(): Promise<CategoryRow[]> {
  const { tenant } = await requireActiveTenant();
  return (await listCategoriesApi(tenant.id)).map((c) => toRow(c, tenant.id));
}

/** The ids of the categories whose name or handle contains `search` (the API decides what matches). */
export async function searchCategoryIds(search: string): Promise<string[]> {
  const { tenant } = await requireActiveTenant();
  return (await listCategoriesApi(tenant.id, { search })).map((c) => c.id);
}

/** The category tree, any depth; with `rootId` only that category and what is inside it. A missing `rootId` is a NOT_FOUND error. */
export async function getCategoryTree(rootId?: string): Promise<CategoryTreeNode[]> {
  const { tenant } = await requireActiveTenant();
  return getCategoryTreeApi(tenant.id, { rootId });
}

/** Top-level category down to `id` (the category itself is the last item). */
export async function getCategoryBreadcrumb(id: string): Promise<CategoryAncestorApi[]> {
  const { tenant } = await requireActiveTenant();
  return getCategoryAncestorsApi(tenant.id, id, true);
}

export async function getCategory(id: string): Promise<Category | null> {
  const { tenant } = await requireActiveTenant();
  try {
    return toRow(await getCategoryApi(tenant.id, id), tenant.id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

/** `id` is chosen by the browser for a new category, so the image can be uploaded into its folder before it exists. */
export async function createCategory(input: ReturnType<typeof normalize>, id?: string): Promise<{ id: string }> {
  const { tenant } = await requireActiveTenant("catalog:manage");
  const created = await createCategoryApi(tenant.id, id ? { id, ...input } : input);
  return { id: created.id };
}

export async function updateCategory(id: string, input: ReturnType<typeof normalize>): Promise<void> {
  const { tenant } = await requireActiveTenant("catalog:manage");
  await updateCategoryApi(tenant.id, id, input);
}

/** Switches a category on or off without touching anything else. */
export async function setCategoryActive(id: string, isActive: boolean): Promise<void> {
  const { tenant } = await requireActiveTenant("catalog:manage");
  await updateCategoryApi(tenant.id, id, { isActive });
}

/** What still depends on a category: its subcategories and products, and how many products would be left with no category. */
export async function getCategoryDependencies(id: string): Promise<CategoryDependenciesApi> {
  const { tenant } = await requireActiveTenant();
  return getCategoryDependenciesApi(tenant.id, id);
}

/**
 * Deletes a category. An empty one is simply deleted. With subcategories or products the caller says where they go (`childrenTo`,
 * `productsTo`); without that the API refuses with a message that says what is left. The API moves the contents and deletes the
 * category in one transaction, so there is no partial result.
 */
export async function deleteCategory(id: string, choice: DeleteCategoryChoiceApi = {}): Promise<DeleteCategoryResultApi> {
  const { tenant } = await requireActiveTenant("catalog:delete");
  return deleteCategoryApi(tenant.id, id, choice);
}

/** Shape the validated form input for the service layer. */
export function normalize(input: { name: string; slug?: string; description?: string | null; parentId?: string | null; displayOrder?: number; isActive?: boolean; imagePath?: string | null }) {
  return {
    name: input.name,
    slug: input.slug,
    description: input.description ?? null,
    parentId: input.parentId ?? null,
    displayOrder: input.displayOrder ?? 0,
    isActive: input.isActive ?? true,
    imagePath: input.imagePath ?? null,
  };
}

/** A product of a category's list, and whether it is in the category itself (false: only through a subcategory). */
export type CategoryProductRow = ProductRow & { isDirect: boolean };

/** One page of a category's products, with the two counts the API reports (they do not depend on the filters or the page). */
export type CategoryProductsPage = Paged<CategoryProductRow> & { directCount: number; totalCount: number };

export async function listCategoryProducts(id: string, view: CategoryProductsView): Promise<CategoryProductsPage> {
  const { tenant } = await requireActiveTenant();
  const { items, meta } = await listCategoryProductsApi(tenant.id, id, toCategoryProductsApiQuery(view, PAGE_SIZE));
  return {
    items: items.map((p) => ({ ...toListRow(p), isDirect: p.isDirect })),
    total: meta.total,
    page: meta.page,
    pageSize: PAGE_SIZE,
    directCount: meta.directCount ?? 0,
    totalCount: meta.totalCount ?? 0,
  };
}

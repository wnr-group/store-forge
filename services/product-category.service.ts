import "server-only";
import { bulkProductCategoriesApi, getProductCategoriesApi, setProductCategoriesApi, type BulkProductCategoriesApiInput, type BulkProductCategoriesApiResult, type ProductCategoryApi } from "@/lib/api/endpoints/product-category-api";
import { requireActiveTenant } from "@/lib/tenant/context";

/** What categories a product is in. The API owns the rules (same organization, the main category is one of them). */
export type { ProductCategoryApi as ProductCategory };

/** The categories of a product, main one first. A product that does not exist is the API's NOT_FOUND error. */
export async function getProductCategories(productId: string): Promise<ProductCategoryApi[]> {
  const { tenant } = await requireActiveTenant();
  return getProductCategoriesApi(tenant.id, productId);
}

/** Replaces the whole set of categories of a product. Safe to repeat. */
export async function setProductCategories(productId: string, input: { categoryIds: string[]; primaryCategoryId: string | null }): Promise<ProductCategoryApi[]> {
  const { tenant } = await requireActiveTenant("catalog:manage");
  return setProductCategoriesApi(tenant.id, productId, input);
}

/**
 * The same categories for many products in one all-or-nothing request: `add` puts them in the categories and keeps what they have,
 * `remove` takes them out of the categories and keeps their others. Both can be repeated safely.
 */
export async function changeProductsCategories(input: BulkProductCategoriesApiInput): Promise<BulkProductCategoriesApiResult> {
  const { tenant } = await requireActiveTenant("catalog:manage");
  return bulkProductCategoriesApi(tenant.id, input);
}

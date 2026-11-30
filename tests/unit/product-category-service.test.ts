import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

/** `services/product-category.service.ts`: the verified organization, the right permission, and nothing sent when the check fails. */

const tenant = { id: "11111111-1111-4111-8111-111111111111" };
const PRODUCT = "22222222-2222-4222-8222-222222222222";
const requireActiveTenant = vi.fn<(permission?: string) => Promise<{ tenant: typeof tenant; role: string }>>(async () => ({ tenant, role: "owner" }));
vi.mock("@/lib/tenant/context", () => ({ requireActiveTenant: (p?: string) => requireActiveTenant(p) }));

const api = { get: vi.fn(), set: vi.fn(), bulk: vi.fn() };
vi.mock("@/lib/api/endpoints/product-category-api", () => ({
  getProductCategoriesApi: (...a: unknown[]) => api.get(...a),
  setProductCategoriesApi: (...a: unknown[]) => api.set(...a),
  bulkProductCategoriesApi: (...a: unknown[]) => api.bulk(...a),
}));

beforeEach(() => vi.clearAllMocks());

describe("product category service", () => {
  it("reads a product's categories for the verified organization", async () => {
    api.get.mockResolvedValue([{ id: "c1", isPrimary: true }]);
    const { getProductCategories } = await import("@/services/product-category.service");
    await expect(getProductCategories(PRODUCT)).resolves.toEqual([{ id: "c1", isPrimary: true }]);
    expect(api.get).toHaveBeenCalledWith(tenant.id, PRODUCT);
  });

  it("lets the API's NOT_FOUND for a missing product through", async () => {
    api.get.mockRejectedValue(new AppError("NOT_FOUND", "That product no longer exists."));
    const { getProductCategories } = await import("@/services/product-category.service");
    await expect(getProductCategories(PRODUCT)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("replaces the set under catalog:manage, with the whole set and the main category", async () => {
    api.set.mockResolvedValue([]);
    const { setProductCategories } = await import("@/services/product-category.service");
    await setProductCategories(PRODUCT, { categoryIds: ["a", "b"], primaryCategoryId: "b" });
    expect(requireActiveTenant).toHaveBeenCalledWith("catalog:manage");
    expect(api.set).toHaveBeenCalledWith(tenant.id, PRODUCT, { categoryIds: ["a", "b"], primaryCategoryId: "b" });
  });

  it("changes the categories of many products under catalog:manage, in the mode it is given", async () => {
    api.bulk.mockResolvedValue({ mode: "remove", matchedProducts: 2, updatedProducts: 2, assignmentsAdded: 0, assignmentsRemoved: 2 });
    const { changeProductsCategories } = await import("@/services/product-category.service");
    const res = await changeProductsCategories({ productIds: ["p1", "p2"], categoryIds: ["c1"], mode: "remove" });
    expect(res).toMatchObject({ updatedProducts: 2, assignmentsRemoved: 2 });
    expect(requireActiveTenant).toHaveBeenCalledWith("catalog:manage");
    expect(api.bulk).toHaveBeenCalledWith(tenant.id, { productIds: ["p1", "p2"], categoryIds: ["c1"], mode: "remove" });
  });

  it("does not change many products when the permission check fails", async () => {
    requireActiveTenant.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { changeProductsCategories } = await import("@/services/product-category.service");
    await expect(changeProductsCategories({ productIds: ["p1"], categoryIds: ["c1"], mode: "add" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(api.bulk).not.toHaveBeenCalled();
  });

  it("does not call the API when the permission check fails", async () => {
    requireActiveTenant.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { setProductCategories } = await import("@/services/product-category.service");
    await expect(setProductCategories(PRODUCT, { categoryIds: [], primaryCategoryId: null })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(api.set).not.toHaveBeenCalled();
  });
});

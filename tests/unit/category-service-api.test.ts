import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

/** `services/category.service.ts` in API mode: same return shapes, no database access, permission checked first. */

const tenant = { id: "11111111-1111-4111-8111-111111111111" };
const requireActiveTenant = vi.fn<(permission?: string) => Promise<{ tenant: typeof tenant; role: string }>>(async () => ({ tenant, role: "owner" }));
const withTenantDb = vi.fn(async () => {
  throw new Error("the database path must not be used in API mode");
});
vi.mock("@/lib/tenant/context", () => ({
  requireActiveTenant: (p?: string) => requireActiveTenant(p),
  withTenantDb: () => withTenantDb(),
}));

const api = {
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  tree: vi.fn(),
  ancestors: vi.fn(),
  products: vi.fn(),
  deps: vi.fn(),
};
vi.mock("@/lib/api/endpoints/category-api", () => ({
  listCategoriesApi: (...a: unknown[]) => api.list(...a),
  getCategoryApi: (...a: unknown[]) => api.get(...a),
  createCategoryApi: (...a: unknown[]) => api.create(...a),
  updateCategoryApi: (...a: unknown[]) => api.update(...a),
  deleteCategoryApi: (...a: unknown[]) => api.remove(...a),
  getCategoryTreeApi: (...a: unknown[]) => api.tree(...a),
  getCategoryAncestorsApi: (...a: unknown[]) => api.ancestors(...a),
  listCategoryProductsApi: (...a: unknown[]) => api.products(...a),
  getCategoryDependenciesApi: (...a: unknown[]) => api.deps(...a),
}));

const wire = {
  id: "c1",
  name: "Shoes",
  slug: "shoes",
  description: null,
  parentId: null,
  parentName: null,
  productCount: 3,
  childCount: 0,
  imagePath: null,
  displayOrder: 2,
  isActive: true,
  createdAt: "2026-01-02T03:04:05.000Z",
  updatedAt: "2026-01-03T03:04:05.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.API_BASE_URL = "http://localhost:4000/api/v1";
  process.env.AUTH_BFF_SECRET = "s".repeat(40);
});

describe("category service in API mode", () => {
  it("lists with Date fields and the tenant id, for the verified active tenant", async () => {
    api.list.mockResolvedValue([wire]);
    const { listCategories } = await import("@/services/category.service");
    const rows = await listCategories();
    expect(api.list).toHaveBeenCalledWith(tenant.id);
    expect(rows[0]).toMatchObject({ id: "c1", tenantId: tenant.id, productCount: 3, displayOrder: 2, isActive: true, childCount: 0 });
    expect(rows[0].createdAt).toBeInstanceOf(Date);
    expect(withTenantDb).not.toHaveBeenCalled();
  });

  it("reads the tree of the verified tenant, the whole tree or one branch", async () => {
    api.tree.mockResolvedValue([{ id: "c1", children: [] }]);
    const { getCategoryTree } = await import("@/services/category.service");
    await expect(getCategoryTree()).resolves.toEqual([{ id: "c1", children: [] }]);
    expect(api.tree).toHaveBeenLastCalledWith(tenant.id, { rootId: undefined });
    await getCategoryTree("c9");
    expect(api.tree).toHaveBeenLastCalledWith(tenant.id, { rootId: "c9" });
    expect(withTenantDb).not.toHaveBeenCalled();
  });

  it("lets a missing branch surface as the API's NOT_FOUND error", async () => {
    api.tree.mockRejectedValue(new AppError("NOT_FOUND", "That category no longer exists."));
    const { getCategoryTree } = await import("@/services/category.service");
    await expect(getCategoryTree("gone")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("searches through the API and returns only the matching ids", async () => {
    api.list.mockResolvedValue([wire, { ...wire, id: "c2" }]);
    const { searchCategoryIds } = await import("@/services/category.service");
    await expect(searchCategoryIds("sho")).resolves.toEqual(["c1", "c2"]);
    expect(api.list).toHaveBeenCalledWith(tenant.id, { search: "sho" });
  });

  it("asks for the breadcrumb including the category itself", async () => {
    api.ancestors.mockResolvedValue([{ id: "a", name: "A", slug: "a", depth: 1 }]);
    const { getCategoryBreadcrumb } = await import("@/services/category.service");
    await expect(getCategoryBreadcrumb("c1")).resolves.toEqual([{ id: "a", name: "A", slug: "a", depth: 1 }]);
    expect(api.ancestors).toHaveBeenCalledWith(tenant.id, "c1", true);
  });

  it("switches a category on or off with a PATCH that carries only isActive, after the permission check", async () => {
    api.update.mockResolvedValue(wire);
    const { setCategoryActive } = await import("@/services/category.service");
    await setCategoryActive("c1", false);
    expect(requireActiveTenant).toHaveBeenCalledWith("catalog:manage");
    expect(api.update).toHaveBeenCalledWith(tenant.id, "c1", { isActive: false });
  });

  it("does not call the API to switch a category when the permission check fails", async () => {
    requireActiveTenant.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { setCategoryActive } = await import("@/services/category.service");
    await expect(setCategoryActive("c1", true)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(api.update).not.toHaveBeenCalled();
  });

  it("lists the products of a category for the verified organization, with the API's names and the two counts", async () => {
    const row = {
      id: "p1", name: "Pixel", slug: "pixel", sku: "PX-1", status: "active", priceMinor: 60000, hasVariants: false, variantCount: 0, trackInventory: true, stock: 4,
      lowStockThreshold: 5, categoryName: "Android", imagePath: null, updatedAt: "2026-01-02T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z", isDirect: false,
    };
    api.products.mockResolvedValue({ items: [row], meta: { page: 2, limit: 20, total: 21, totalPages: 2, directCount: 3, totalCount: 9 } });
    const { listCategoryProducts } = await import("@/services/category.service");
    const { DEFAULT_VIEW } = await import("@/lib/categories/products-query");
    const res = await listCategoryProducts("c1", { ...DEFAULT_VIEW, page: 2, q: "pix", sub: true, sort: "price", dir: "asc", min: "10" });
    expect(api.products).toHaveBeenCalledWith(tenant.id, "c1", expect.objectContaining({ page: 2, limit: 20, search: "pix", include_descendants: "true", sort_by: "price", sort_order: "asc", min_price: "10", status: "all", stock_status: "all" }));
    expect(res).toMatchObject({ total: 21, page: 2, pageSize: 20, directCount: 3, totalCount: 9 });
    expect(res.items[0]).toMatchObject({ id: "p1", isDirect: false, priceMinor: 60000 });
    expect(res.items[0].updatedAt).toBeInstanceOf(Date);
    expect(withTenantDb).not.toHaveBeenCalled();
  });

  it("reads what a category still holds, for the verified organization", async () => {
    api.deps.mockResolvedValue({ childCount: 2, productCount: 5, uncategorisedIfRemoved: 1 });
    const { getCategoryDependencies } = await import("@/services/category.service");
    await expect(getCategoryDependencies("c1")).resolves.toEqual({ childCount: 2, productCount: 5, uncategorisedIfRemoved: 1 });
    expect(api.deps).toHaveBeenCalledWith(tenant.id, "c1");
  });

  it("deletes with the choice of where the contents go, in one API call, and returns what was moved", async () => {
    api.remove.mockResolvedValue({ movedChildren: 1, movedProducts: 2, detachedProducts: 0, uncategorisedProducts: 0 });
    const { deleteCategory } = await import("@/services/category.service");
    await expect(deleteCategory("c1", { childrenTo: "root", productsTo: "c2" })).resolves.toMatchObject({ movedChildren: 1, movedProducts: 2 });
    expect(api.remove).toHaveBeenCalledTimes(1);
    expect(api.remove).toHaveBeenCalledWith(tenant.id, "c1", { childrenTo: "root", productsTo: "c2" });
    await deleteCategory("c1");
    expect(api.remove).toHaveBeenLastCalledWith(tenant.id, "c1", {});
  });

  it("lets the API's NOT_FOUND for a missing category through", async () => {
    api.products.mockRejectedValue(new AppError("NOT_FOUND", "That category no longer exists."));
    const { listCategoryProducts } = await import("@/services/category.service");
    const { DEFAULT_VIEW } = await import("@/lib/categories/products-query");
    await expect(listCategoryProducts("gone", DEFAULT_VIEW)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("returns null when the API says the category does not exist", async () => {
    api.get.mockRejectedValue(new AppError("NOT_FOUND", "That category no longer exists."));
    const { getCategory } = await import("@/services/category.service");
    await expect(getCategory("c1")).resolves.toBeNull();
  });

  it("rethrows other errors from a read", async () => {
    api.get.mockRejectedValue(new AppError("FORBIDDEN", "nope"));
    const { getCategory } = await import("@/services/category.service");
    await expect(getCategory("c1")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it.each([
    ["create", "catalog:manage"],
    ["update", "catalog:manage"],
    ["delete", "catalog:delete"],
  ])("%s requires %s before calling the API", async (op, permission) => {
    requireActiveTenant.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const svc = await import("@/services/category.service");
    const input = svc.normalize({ name: "Shoes" });
    const call = op === "create" ? svc.createCategory(input) : op === "update" ? svc.updateCategory("c1", input) : svc.deleteCategory("c1");
    await expect(call).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(requireActiveTenant).toHaveBeenCalledWith(permission);
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it("normalizes the whole form: order, status and image, with their defaults", async () => {
    const svc = await import("@/services/category.service");
    expect(svc.normalize({ name: "Shoes" })).toEqual({ name: "Shoes", slug: undefined, description: null, parentId: null, displayOrder: 0, isActive: true, imagePath: null });
    expect(svc.normalize({ name: "Shoes", slug: "shoes", description: "d", parentId: "p1", displayOrder: 4, isActive: false, imagePath: "t/categories/c1/a.png" })).toEqual({
      name: "Shoes",
      slug: "shoes",
      description: "d",
      parentId: "p1",
      displayOrder: 4,
      isActive: false,
      imagePath: "t/categories/c1/a.png",
    });
  });

  it("creates with the id the browser chose, so the image can be uploaded under it first", async () => {
    api.create.mockResolvedValue({ ...wire, id: "c9" });
    const svc = await import("@/services/category.service");
    const input = svc.normalize({ name: "Shoes", imagePath: "t/categories/c9/a.png" });
    await expect(svc.createCategory(input, "c9")).resolves.toEqual({ id: "c9" });
    expect(api.create).toHaveBeenCalledWith(tenant.id, { id: "c9", ...input });
  });

  it("updates every field of the form in one request", async () => {
    const svc = await import("@/services/category.service");
    const input = svc.normalize({ name: "Shoes", parentId: "p2", displayOrder: 2, isActive: false, imagePath: null });
    await svc.updateCategory("c1", input);
    expect(api.update).toHaveBeenCalledWith(tenant.id, "c1", { name: "Shoes", slug: undefined, description: null, parentId: "p2", displayOrder: 2, isActive: false, imagePath: null });
  });

  it("creates, updates and deletes through the API with the normalized input", async () => {
    api.create.mockResolvedValue(wire);
    const svc = await import("@/services/category.service");
    const input = svc.normalize({ name: "Shoes", parentId: null });
    await expect(svc.createCategory(input)).resolves.toEqual({ id: "c1" });
    await svc.updateCategory("c1", input);
    await svc.deleteCategory("c1");
    expect(api.create).toHaveBeenCalledWith(tenant.id, input);
    expect(api.update).toHaveBeenCalledWith(tenant.id, "c1", input);
    expect(api.remove).toHaveBeenCalledWith(tenant.id, "c1", {});
  });
});

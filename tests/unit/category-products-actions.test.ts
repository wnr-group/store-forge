import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

/** The actions of a category's product list: validated again on the server, then one all-or-nothing change through the service. */

const CATEGORY = "77777777-7777-4777-8777-777777777771";
const OTHER = "77777777-7777-4777-8777-777777777772";
const P1 = "88888888-8888-4888-8888-888888888881";
const P2 = "88888888-8888-4888-8888-888888888882";

type BulkInput = { productIds: string[]; categoryIds: string[]; mode: "add" | "replace" | "remove" };
const svc = {
  change: vi.fn<(input: BulkInput) => Promise<{ mode: string; matchedProducts: number; updatedProducts: number; assignmentsAdded: number; assignmentsRemoved: number }>>(async (i) => ({
    mode: i.mode,
    matchedProducts: i.productIds.length,
    updatedProducts: i.productIds.length,
    assignmentsAdded: i.mode === "add" ? i.productIds.length * i.categoryIds.length : 0,
    assignmentsRemoved: i.mode === "remove" ? i.productIds.length * i.categoryIds.length : 0,
  })),
  find: vi.fn<(categoryId: string, search: string) => Promise<object[]>>(async () => []),
};
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));
vi.mock("@/lib/storefront/cache", () => ({ invalidateStorefront: vi.fn(async () => undefined) }));
vi.mock("@/services/product-category.service", () => ({ changeProductsCategories: (i: BulkInput) => svc.change(i) }));
vi.mock("@/services/product.service", () => ({ findProductsToAdd: (c: string, s: string) => svc.find(c, s) }));
vi.mock("@/services/category.service", () => ({
  createCategory: vi.fn(),
  deleteCategory: vi.fn(),
  listCategories: vi.fn(async () => []),
  normalize: vi.fn(),
  setCategoryActive: vi.fn(),
  updateCategory: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

describe("adding products to a category", () => {
  it("puts the products in the category, keeping their others, and reports what changed", async () => {
    const { addProductsToCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await addProductsToCategoryAction(CATEGORY, [P1, P2]);
    expect(res).toEqual({ ok: true, data: { updated: 2, added: 2, removed: 0, matched: 2 } });
    expect(svc.change).toHaveBeenCalledWith({ productIds: [P1, P2], categoryIds: [CATEGORY], mode: "add" });
    expect(revalidatePath).toHaveBeenCalledWith(`/dashboard/categories/${CATEGORY}`);
  });

  it("reports that nothing changed when the products were already in the category", async () => {
    svc.change.mockResolvedValueOnce({ mode: "add", matchedProducts: 2, updatedProducts: 0, assignmentsAdded: 0, assignmentsRemoved: 0 });
    const { addProductsToCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await addProductsToCategoryAction(CATEGORY, [P1, P2])).toMatchObject({ ok: true, data: { updated: 0, added: 0 } });
  });

  it("puts the same products in more categories", async () => {
    const { addProductsToCategoriesAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await addProductsToCategoriesAction([P1], [CATEGORY, OTHER]);
    expect(res).toMatchObject({ ok: true, data: { added: 2 } });
    expect(svc.change).toHaveBeenCalledWith({ productIds: [P1], categoryIds: [CATEGORY, OTHER], mode: "add" });
    expect(revalidatePath).toHaveBeenCalledWith(`/dashboard/categories/${OTHER}`);
  });
});

describe("removing products from a category", () => {
  it("takes them out of that category only, in one request", async () => {
    const { removeProductsFromCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await removeProductsFromCategoryAction(CATEGORY, [P1, P2]);
    expect(res).toEqual({ ok: true, data: { updated: 2, added: 0, removed: 2, matched: 2 } });
    expect(svc.change).toHaveBeenCalledTimes(1);
    expect(svc.change).toHaveBeenCalledWith({ productIds: [P1, P2], categoryIds: [CATEGORY], mode: "remove" });
  });

  it("can be repeated: removing again changes nothing and still succeeds", async () => {
    svc.change.mockResolvedValueOnce({ mode: "remove", matchedProducts: 1, updatedProducts: 0, assignmentsAdded: 0, assignmentsRemoved: 0 });
    const { removeProductsFromCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await removeProductsFromCategoryAction(CATEGORY, [P1])).toMatchObject({ ok: true, data: { updated: 0, removed: 0 } });
  });
});

describe("validation, permissions and failures", () => {
  it.each([
    ["no products", [CATEGORY, []]],
    ["a product id that is not a UUID", [CATEGORY, ["nope"]]],
    ["more than 100 products", [CATEGORY, Array.from({ length: 101 }, (_, i) => `88888888-8888-4888-8888-${String(i).padStart(12, "0")}`)]],
    ["a category id that is not a UUID", ["nope", [P1]]],
  ])("rejects %s without calling the service", async (_label, [category, products]) => {
    const { addProductsToCategoryAction, removeProductsFromCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await addProductsToCategoryAction(category, products)).ok).toBe(false);
    expect((await removeProductsFromCategoryAction(category, products)).ok).toBe(false);
    expect(svc.change).not.toHaveBeenCalled();
  });

  it("rejects an empty or too long list of categories", async () => {
    const { addProductsToCategoriesAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await addProductsToCategoriesAction([P1], [])).ok).toBe(false);
    expect((await addProductsToCategoriesAction([P1], Array.from({ length: 51 }, (_, i) => `77777777-7777-4777-8777-${String(i).padStart(12, "0")}`))).ok).toBe(false);
    expect(svc.change).not.toHaveBeenCalled();
  });

  it("returns a permission failure, and the API's refusal of a product or category that is not in the store, as failed results", async () => {
    svc.change.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { removeProductsFromCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await removeProductsFromCategoryAction(CATEGORY, [P1])).toMatchObject({ ok: false, code: "FORBIDDEN" });
    svc.change.mockRejectedValueOnce(new AppError("VALIDATION", "One or more of the selected products no longer exist.", undefined, "PRODUCT_NOT_FOUND"));
    expect(await removeProductsFromCategoryAction(CATEGORY, [P1])).toMatchObject({ ok: false, error: "One or more of the selected products no longer exist.", code: "VALIDATION" });
  });
});

describe("searchProductsToAddAction", () => {
  const product = { id: P1, name: "Pixel", slug: "pixel", sku: "PX-1", status: "active", priceMinor: 1000, hasVariants: false, variantCount: 0, trackInventory: true, stock: 1, lowStockThreshold: 5, categoryName: null, imagePath: null, updatedAt: new Date(), createdAt: new Date() };

  it("returns only what the list shows, for the category and the search it was given", async () => {
    svc.find.mockResolvedValueOnce([product]);
    const { searchProductsToAddAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await searchProductsToAddAction(CATEGORY, "  pix ");
    expect(svc.find).toHaveBeenCalledWith(CATEGORY, "pix");
    expect(res).toEqual({ ok: true, data: [{ id: P1, name: "Pixel", sku: "PX-1", status: "active", priceMinor: 1000, hasVariants: false, imagePath: null }] });
  });

  it("treats a missing search as an empty one, and rejects a bad category id or an overlong search", async () => {
    const { searchProductsToAddAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await searchProductsToAddAction(CATEGORY, undefined)).ok).toBe(true);
    expect(svc.find).toHaveBeenLastCalledWith(CATEGORY, "");
    expect((await searchProductsToAddAction("nope", "a")).ok).toBe(false);
    expect((await searchProductsToAddAction(CATEGORY, "x".repeat(101))).ok).toBe(false);
  });

  it("returns a permission failure as a failed result", async () => {
    svc.find.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { searchProductsToAddAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await searchProductsToAddAction(CATEGORY, "a")).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

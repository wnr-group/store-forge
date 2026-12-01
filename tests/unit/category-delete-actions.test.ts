import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

/** `deleteCategoryAction` and `getCategoryDependenciesAction`: validated again on the server, then ONE call that moves and deletes. */

const ID = "99999999-9999-4999-8999-999999999991";
const TARGET = "99999999-9999-4999-8999-999999999992";

const result = { movedChildren: 2, movedProducts: 5, detachedProducts: 0, uncategorisedProducts: 0 };
const svc = {
  remove: vi.fn<(id: string, choice: { childrenTo?: string; productsTo?: string }) => Promise<typeof result>>(async () => result),
  deps: vi.fn<(id: string) => Promise<{ childCount: number; productCount: number; uncategorisedIfRemoved: number }>>(async () => ({ childCount: 2, productCount: 5, uncategorisedIfRemoved: 1 })),
};
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));
vi.mock("@/lib/storefront/cache", () => ({ invalidateStorefront: vi.fn(async () => undefined) }));
vi.mock("@/services/product-category.service", () => ({ changeProductsCategories: vi.fn() }));
vi.mock("@/services/product.service", () => ({ findProductsToAdd: vi.fn() }));
vi.mock("@/services/category.service", () => ({
  createCategory: vi.fn(),
  deleteCategory: (id: string, choice: { childrenTo?: string; productsTo?: string }) => svc.remove(id, choice),
  getCategoryDependencies: (id: string) => svc.deps(id),
  listCategories: vi.fn(async () => []),
  normalize: vi.fn(),
  setCategoryActive: vi.fn(),
  updateCategory: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

describe("deleteCategoryAction", () => {
  it("deletes an empty category with no choices, in a single call", async () => {
    const { deleteCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await deleteCategoryAction(ID);
    expect(res).toMatchObject({ ok: true, data: result });
    expect(svc.remove).toHaveBeenCalledTimes(1);
    expect(svc.remove).toHaveBeenCalledWith(ID, {});
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/categories");
  });

  it("sends the choices along with the delete, so the API moves and deletes in one transaction (never as separate requests)", async () => {
    const { deleteCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    await deleteCategoryAction(ID, { childrenTo: "root", productsTo: TARGET });
    expect(svc.remove).toHaveBeenCalledTimes(1);
    expect(svc.remove).toHaveBeenCalledWith(ID, { childrenTo: "root", productsTo: TARGET });
    await deleteCategoryAction(ID, { childrenTo: TARGET, productsTo: "none" });
    expect(svc.remove).toHaveBeenLastCalledWith(ID, { childrenTo: TARGET, productsTo: "none" });
  });

  it.each([
    ["a category id that is not a UUID", ["nope", {}]],
    ["childrenTo that is not 'root' or an id", [ID, { childrenTo: "top" }]],
    ["productsTo that is not 'none' or an id", [ID, { productsTo: "nowhere" }]],
    ["a childrenTo of 'none' (that word belongs to the products)", [ID, { childrenTo: "none" }]],
    ["a productsTo of 'root'", [ID, { productsTo: "root" }]],
    ["an empty choice", [ID, { childrenTo: "" }]],
  ])("rejects %s without calling the service", async (_label, [id, choice]) => {
    const { deleteCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await deleteCategoryAction(id, choice)).ok).toBe(false);
    expect(svc.remove).not.toHaveBeenCalled();
  });

  it("returns the API's 409 (what is still unresolved) and its refusals as failed results, so the dialog can show them", async () => {
    svc.remove.mockRejectedValueOnce(new AppError("CONFLICT", "This category still has 1 product. Move or remove them first, then delete it.", undefined, "CATEGORY_HAS_DEPENDENCIES"));
    const { deleteCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await deleteCategoryAction(ID, { childrenTo: "root" })).toMatchObject({ ok: false, code: "CONFLICT", error: expect.stringContaining("still has 1 product") });
    svc.remove.mockRejectedValueOnce(new AppError("VALIDATION", "The subcategories cannot be moved into the category being deleted, or into one of its own subcategories."));
    expect(await deleteCategoryAction(ID, { childrenTo: TARGET })).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  it("returns a permission failure as a failed result and does not refresh anything", async () => {
    svc.remove.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { deleteCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await deleteCategoryAction(ID)).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("getCategoryDependenciesAction", () => {
  it("returns what the category holds, without changing anything", async () => {
    const { getCategoryDependenciesAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await getCategoryDependenciesAction(ID)).toEqual({ ok: true, data: { childCount: 2, productCount: 5, uncategorisedIfRemoved: 1 } });
    expect(svc.remove).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects an id that is not a UUID and returns the API's refusal", async () => {
    const { getCategoryDependenciesAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await getCategoryDependenciesAction("nope")).ok).toBe(false);
    svc.deps.mockRejectedValueOnce(new AppError("NOT_FOUND", "That category no longer exists."));
    expect(await getCategoryDependenciesAction(ID)).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

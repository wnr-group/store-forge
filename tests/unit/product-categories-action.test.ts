import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { productCategoriesSchema } from "@/lib/validations/catalog";

/** `setProductCategoriesAction` and the schema behind it: validated again on the server, then one call that replaces the whole set. */

const PRODUCT = "55555555-5555-4555-8555-555555555555";
const A = "66666666-6666-4666-8666-666666666661";
const B = "66666666-6666-4666-8666-666666666662";
const C = "66666666-6666-4666-8666-666666666663";

const svc = { set: vi.fn<(id: string, input: { categoryIds: string[]; primaryCategoryId: string | null }) => Promise<{ id: string }[]>>(async () => []) };
vi.mock("@/services/product-category.service", () => ({ setProductCategories: (id: string, input: { categoryIds: string[]; primaryCategoryId: string | null }) => svc.set(id, input) }));
vi.mock("@/services/product.service", () => ({
  buildQuickEditPayload: vi.fn(),
  createProduct: vi.fn(),
  deleteProducts: vi.fn(),
  duplicateProduct: vi.fn(),
  getProductForQuickEdit: vi.fn(),
  readQuickEdit: vi.fn(),
  setProductsStatus: vi.fn(),
  updateProduct: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/storefront/cache", () => ({ invalidateStorefront: vi.fn(async () => undefined) }));

beforeEach(() => vi.clearAllMocks());

describe("productCategoriesSchema", () => {
  it("accepts a set with its main category, and an empty set", () => {
    expect(productCategoriesSchema.safeParse({ categoryIds: [A, B, C], primaryCategoryId: B }).success).toBe(true);
    expect(productCategoriesSchema.parse({})).toEqual({ categoryIds: [], primaryCategoryId: null });
  });

  it("requires the main category to be one of the categories", () => {
    const r = productCategoriesSchema.safeParse({ categoryIds: [A], primaryCategoryId: B });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0]).toMatchObject({ path: ["primaryCategoryId"], message: "The main category must be one of the selected categories." });
    expect(productCategoriesSchema.safeParse({ categoryIds: [], primaryCategoryId: A }).success).toBe(false);
  });

  it("drops repeated ids and refuses more than 50 or ids that are not UUIDs", () => {
    expect(productCategoriesSchema.parse({ categoryIds: [A, A, B] }).categoryIds).toEqual([A, B]);
    expect(productCategoriesSchema.safeParse({ categoryIds: Array.from({ length: 51 }, (_, i) => `66666666-6666-4666-8666-${String(i).padStart(12, "0")}`) }).success).toBe(false);
    expect(productCategoriesSchema.safeParse({ categoryIds: ["nope"] }).success).toBe(false);
    expect(productCategoriesSchema.safeParse({ categoryIds: [A], primaryCategoryId: "nope" }).success).toBe(false);
  });
});

describe("setProductCategoriesAction", () => {
  it("replaces the product's categories with the set and the main category it was given", async () => {
    svc.set.mockResolvedValueOnce([{ id: A }, { id: B }]);
    const { setProductCategoriesAction } = await import("@/app/(dashboard)/dashboard/products/actions");
    const res = await setProductCategoriesAction(PRODUCT, { categoryIds: [B, A], primaryCategoryId: B });
    expect(res).toMatchObject({ ok: true, data: { count: 2 } });
    expect(svc.set).toHaveBeenCalledWith(PRODUCT, { categoryIds: [B, A], primaryCategoryId: B });
  });

  it("clears the categories with an empty set", async () => {
    const { setProductCategoriesAction } = await import("@/app/(dashboard)/dashboard/products/actions");
    expect((await setProductCategoriesAction(PRODUCT, { categoryIds: [], primaryCategoryId: null })).ok).toBe(true);
    expect(svc.set).toHaveBeenCalledWith(PRODUCT, { categoryIds: [], primaryCategoryId: null });
  });

  it("can be repeated: the same input makes the same call and succeeds again", async () => {
    const { setProductCategoriesAction } = await import("@/app/(dashboard)/dashboard/products/actions");
    const input = { categoryIds: [A, B], primaryCategoryId: A };
    expect((await setProductCategoriesAction(PRODUCT, input)).ok).toBe(true);
    expect((await setProductCategoriesAction(PRODUCT, input)).ok).toBe(true);
    expect(svc.set).toHaveBeenCalledTimes(2);
    expect(svc.set.mock.calls[0]).toEqual(svc.set.mock.calls[1]);
  });

  it.each([
    ["a main category outside the set", { categoryIds: [A], primaryCategoryId: B }],
    ["ids that are not UUIDs", { categoryIds: ["x"], primaryCategoryId: null }],
    ["more than 50 categories", { categoryIds: Array.from({ length: 51 }, (_, i) => `66666666-6666-4666-8666-${String(i).padStart(12, "0")}`), primaryCategoryId: null }],
  ])("rejects %s without calling the service", async (_label, input) => {
    const { setProductCategoriesAction } = await import("@/app/(dashboard)/dashboard/products/actions");
    expect((await setProductCategoriesAction(PRODUCT, input)).ok).toBe(false);
    expect(svc.set).not.toHaveBeenCalled();
  });

  it("rejects a product id that is not a UUID", async () => {
    const { setProductCategoriesAction } = await import("@/app/(dashboard)/dashboard/products/actions");
    expect((await setProductCategoriesAction("nope", { categoryIds: [], primaryCategoryId: null })).ok).toBe(false);
    expect(svc.set).not.toHaveBeenCalled();
  });

  it("returns the API's refusal as a failed result the form can show, and a permission failure the same way", async () => {
    svc.set.mockRejectedValueOnce(new AppError("VALIDATION", "One or more of the selected categories no longer exist.", undefined, "CATEGORY_NOT_FOUND"));
    const { setProductCategoriesAction } = await import("@/app/(dashboard)/dashboard/products/actions");
    expect(await setProductCategoriesAction(PRODUCT, { categoryIds: [A], primaryCategoryId: A })).toMatchObject({ ok: false, error: "One or more of the selected categories no longer exist.", code: "VALIDATION" });
    svc.set.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    expect(await setProductCategoriesAction(PRODUCT, { categoryIds: [A], primaryCategoryId: A })).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

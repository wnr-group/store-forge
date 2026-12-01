import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

/** `saveCategoryAction`: validated again on the server, then the right service call; the browser is never trusted. */

const ID = "33333333-3333-4333-8333-333333333333";
const PARENT = "44444444-4444-4444-8444-444444444444";

const svc = {
  create: vi.fn<(input: unknown, id?: string) => Promise<{ id: string }>>(async () => ({ id: ID })),
  update: vi.fn<(id: string, input: unknown) => Promise<void>>(async () => undefined),
  remove: vi.fn<(id: string) => Promise<void>>(async () => undefined),
  setActive: vi.fn<(id: string, on: boolean) => Promise<void>>(async () => undefined),
};
vi.mock("@/services/category.service", async () => {
  const actual = await vi.importActual<typeof import("@/services/category.service")>("@/services/category.service");
  return {
    normalize: actual.normalize,
    createCategory: (input: unknown, id?: string) => svc.create(input, id),
    updateCategory: (id: string, input: unknown) => svc.update(id, input),
    deleteCategory: (id: string) => svc.remove(id),
    setCategoryActive: (id: string, on: boolean) => svc.setActive(id, on),
    listCategories: vi.fn(async () => []),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/storefront/cache", () => ({ invalidateStorefront: vi.fn(async () => undefined) }));

beforeEach(() => vi.clearAllMocks());

const body = { name: "Android", slug: "android", description: "Phones", parentId: PARENT, displayOrder: 3, isActive: false, imagePath: `t/categories/${ID}/a.png` };

describe("saveCategoryAction", () => {
  it("creates with the id the browser chose, and every field of the form", async () => {
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await saveCategoryAction("create", ID, body);
    expect(res).toMatchObject({ ok: true, data: { id: ID } });
    expect(svc.create).toHaveBeenCalledWith({ name: "Android", slug: "android", description: "Phones", parentId: PARENT, displayOrder: 3, isActive: false, imagePath: `t/categories/${ID}/a.png` }, ID);
    expect(svc.update).not.toHaveBeenCalled();
  });

  it("updates an existing category with the same fields", async () => {
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    await saveCategoryAction("edit", ID, { ...body, parentId: null, imagePath: null });
    expect(svc.update).toHaveBeenCalledWith(ID, expect.objectContaining({ parentId: null, imagePath: null, displayOrder: 3, isActive: false }));
    expect(svc.create).not.toHaveBeenCalled();
  });

  it("applies the defaults for a form that sends only a name", async () => {
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    await saveCategoryAction("create", ID, { name: "Shoes" });
    expect(svc.create).toHaveBeenCalledWith({ name: "Shoes", slug: undefined, description: null, parentId: null, displayOrder: 0, isActive: true, imagePath: null }, ID);
  });

  it.each([
    ["a negative order", { displayOrder: -1 }],
    ["a fractional order", { displayOrder: 1.5 }],
    ["an order that is too big", { displayOrder: 100_001 }],
    ["a status that is not a boolean", { isActive: "yes" }],
    ["a parent that is not an id", { parentId: "nope" }],
    ["a slug with capitals", { slug: "Not Valid" }],
    ["an empty name", { name: "  " }],
  ])("rejects %s without calling the service", async (_label, over) => {
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await saveCategoryAction("create", ID, { ...body, ...over });
    expect(res.ok).toBe(false);
    expect(svc.create).not.toHaveBeenCalled();
  });

  it("rejects a mode that is not create or edit, and an id that is not a UUID", async () => {
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await saveCategoryAction("delete", ID, body)).ok).toBe(false);
    expect((await saveCategoryAction("create", "not-an-id", body)).ok).toBe(false);
    expect((await saveCategoryAction("create", undefined, body)).ok).toBe(false);
    expect(svc.create).not.toHaveBeenCalled();
    expect(svc.update).not.toHaveBeenCalled();
  });

  it("returns the API's field errors so the form can show them under the field", async () => {
    svc.create.mockRejectedValueOnce(new AppError("CONFLICT", "That URL handle is already used by another category.", { slug: "This slug is already in use." }, "CATEGORY_SLUG_TAKEN"));
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    const res = await saveCategoryAction("create", ID, body);
    expect(res).toMatchObject({ ok: false, code: "CONFLICT", fieldErrors: { slug: "This slug is already in use." } });
  });

  it("does not save when the permission check fails", async () => {
    svc.update.mockRejectedValueOnce(new AppError("FORBIDDEN", "You do not have permission to do that."));
    const { saveCategoryAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect(await saveCategoryAction("edit", ID, body)).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

describe("setCategoryActiveAction", () => {
  it("switches a category on or off", async () => {
    const { setCategoryActiveAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await setCategoryActiveAction(ID, false)).ok).toBe(true);
    expect(svc.setActive).toHaveBeenCalledWith(ID, false);
  });

  it("rejects input that is not an id and a boolean", async () => {
    const { setCategoryActiveAction } = await import("@/app/(dashboard)/dashboard/categories/actions");
    expect((await setCategoryActiveAction("x", true)).ok).toBe(false);
    expect((await setCategoryActiveAction(ID, "no")).ok).toBe(false);
    expect(svc.setActive).not.toHaveBeenCalled();
  });
});

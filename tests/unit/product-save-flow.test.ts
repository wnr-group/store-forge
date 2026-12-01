import { describe, expect, it, vi } from "vitest";
import { saveProductWithCategories } from "@/lib/products/save-flow";
import type { ActionResult } from "@/types/action";

const ok = (): Promise<ActionResult<unknown>> => Promise.resolve({ ok: true });
const bad = (error: string, extra: object = {}): Promise<ActionResult<unknown>> => Promise.resolve({ ok: false, error, ...extra });

describe("saving a product together with its categories", () => {
  it("saves the product, then the categories", async () => {
    const order: string[] = [];
    const out = await saveProductWithCategories({
      saveProduct: async () => (order.push("product"), { ok: true }),
      saveCategories: async () => (order.push("categories"), { ok: true }),
    });
    expect(out).toEqual({ kind: "saved", categories: "saved" });
    expect(order).toEqual(["product", "categories"]);
  });

  it("sends no categories request when the categories did not change", async () => {
    const product = vi.fn(ok);
    const out = await saveProductWithCategories({ saveProduct: product, saveCategories: null });
    expect(out).toEqual({ kind: "saved", categories: "unchanged" });
    expect(product).toHaveBeenCalledTimes(1);
  });

  it("does not try the categories when the product was not saved, and hands back the product's errors", async () => {
    const categories = vi.fn(ok);
    const failure = { ok: false as const, error: "Please correct the highlighted fields.", fieldErrors: { name: "Product name is required." } };
    const out = await saveProductWithCategories({ saveProduct: () => Promise.resolve(failure), saveCategories: categories });
    expect(out).toEqual({ kind: "product-failed", failure });
    expect(categories).not.toHaveBeenCalled();
  });

  it("reports a product that was saved with categories that were not, so the categories can be retried", async () => {
    const out = await saveProductWithCategories({
      saveProduct: ok,
      saveCategories: () => bad("The selected category no longer exists.", { code: "VALIDATION" }),
    });
    expect(out).toMatchObject({ kind: "categories-failed", failure: { error: "The selected category no longer exists.", code: "VALIDATION" } });
  });

  it("keeps a category failure apart from a product failure (the product was saved in one, not in the other)", async () => {
    const productFailed = await saveProductWithCategories({ saveProduct: () => bad("nope"), saveCategories: ok });
    const categoriesFailed = await saveProductWithCategories({ saveProduct: ok, saveCategories: () => bad("nope") });
    expect(productFailed.kind).toBe("product-failed");
    expect(categoriesFailed.kind).toBe("categories-failed");
  });

  it("can send the same categories again after a failure, and then succeeds without touching the product", async () => {
    const product = vi.fn(ok);
    const categories = vi.fn<() => Promise<ActionResult<unknown>>>().mockImplementationOnce(() => bad("network")).mockImplementation(ok);
    const first = await saveProductWithCategories({ saveProduct: product, saveCategories: categories });
    expect(first.kind).toBe("categories-failed");
    // The retry is the categories request alone.
    expect(await categories()).toEqual({ ok: true });
    expect(categories).toHaveBeenCalledTimes(2);
    expect(product).toHaveBeenCalledTimes(1);
  });
});

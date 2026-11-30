import type { ActionResult } from "@/types/action";

type Failure = Extract<ActionResult<unknown>, { ok: false }>;

/**
 * What happened when a product was saved together with its categories. They are two requests (the product, then its
 * categories), so each outcome is its own case instead of one "failed":
 *  - `product-failed`: the product was not saved, so the categories were not tried. Show its errors on the form.
 *  - `saved`: everything that had to be saved was saved (`categories` says whether there were categories to send).
 *  - `categories-failed`: the product WAS saved but its categories were not. The categories can be sent again: the request
 *    replaces the whole set, so repeating it cannot duplicate or lose anything.
 */
export type SaveOutcome =
  | { kind: "product-failed"; failure: Failure }
  | { kind: "saved"; categories: "saved" | "unchanged" }
  | { kind: "categories-failed"; failure: Failure };

export async function saveProductWithCategories(steps: {
  saveProduct: () => Promise<ActionResult<unknown>>;
  /** Null when the categories did not change: nothing is sent. */
  saveCategories: (() => Promise<ActionResult<unknown>>) | null;
}): Promise<SaveOutcome> {
  const product = await steps.saveProduct();
  if (!product.ok) return { kind: "product-failed", failure: product };
  if (!steps.saveCategories) return { kind: "saved", categories: "unchanged" };
  const categories = await steps.saveCategories();
  return categories.ok ? { kind: "saved", categories: "saved" } : { kind: "categories-failed", failure: categories };
}

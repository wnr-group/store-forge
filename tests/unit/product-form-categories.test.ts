import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/" }));
vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string }) => h("img", { src: p.src, alt: p.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("@/app/(dashboard)/dashboard/products/actions", () => ({ createProductAction: vi.fn(), updateProductAction: vi.fn(), deleteProductsAction: vi.fn(), setProductCategoriesAction: vi.fn() }));
vi.mock("@/app/(dashboard)/dashboard/uploads/actions", () => ({ requestUploadsAction: vi.fn() }));

import { ProductForm } from "@/components/products/product-form";
import type { PickerCategory } from "@/lib/categories/picker";
import type { ProductDetail } from "@/services/product.service";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const row = (id: string, name: string, parentId: string | null = null, over: Partial<PickerCategory> = {}): PickerCategory => ({ id, name, parentId, ...over });

/** Electronics > Mobiles > Android > Samsung > Galaxy S, and Laptops */
const categories = [row("e", "Electronics"), row("m", "Mobiles", "e"), row("a", "Android", "m"), row("s", "Samsung", "a"), row("g", "Galaxy S", "s"), row("l", "Laptops", "e", { isActive: false })];

const detail = (categoryId: string | null): ProductDetail =>
  ({
    product: {
      id: "p1",
      name: "Samsung Galaxy",
      slug: "samsung-galaxy",
      shortDescription: null,
      description: null,
      productType: null,
      categoryId,
      sku: null,
      priceMinor: 100000,
      compareAtPriceMinor: null,
      costMinor: null,
      trackInventory: true,
      quantity: 5,
      lowStockThreshold: 5,
      weightGrams: 0,
      taxRateBps: null,
      hsnCode: null,
      status: "draft",
      updatedAt: new Date("2026-01-01"),
    },
    options: [],
    variants: [],
    images: [],
    collectionIds: [],
  }) as unknown as ProductDetail;

const form = (props: Partial<React.ComponentProps<typeof ProductForm>> = {}) =>
  html(createElement(ProductForm, { mode: "create", currency: "INR", categories, collections: [], canDelete: false, ...props }));

describe("the categories of the product form", () => {
  it("replaces the single dropdown with a searchable multiple selector", () => {
    const out = form();
    expect(out).not.toContain('id="categoryId"');
    const trigger = out.match(/<button[^>]*id="categories"[^>]*>/)?.[0] ?? "";
    expect(trigger).toContain('role="combobox"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(out).toContain("Select categories");
    expect(out).toContain("A product can be in several categories");
  });

  it("starts a new product uncategorised", () => {
    const out = form();
    expect(out).toContain("Uncategorised");
    expect(out).not.toContain('aria-label="Selected categories"');
  });

  it("shows the product's categories as chips with their complete paths, the main one first and marked", () => {
    const out = form({
      mode: "edit",
      initial: detail("a"),
      initialCategories: [
        { id: "e", isPrimary: false },
        { id: "m", isPrimary: false },
        { id: "a", isPrimary: true },
      ],
    });
    expect(out).toContain('aria-label="Selected categories"');
    expect(out).toContain("3 selected");
    const chips = [...out.matchAll(/title="([^"]+)"/g)].map((m) => m[1]).filter((t) => t.includes("Electronics"));
    expect(chips).toEqual(["Electronics › Mobiles › Android", "Electronics", "Electronics › Mobiles"]);
    // One chip carries the "Main" badge, and it comes before the buttons that make the others main.
    expect(out.match(/Main<\/span>/g)).toHaveLength(1);
    expect(out.indexOf("Main</span>")).toBeLessThan(out.indexOf(">Make main<"));
    expect(out.match(/>Make main</g)).toHaveLength(2);
  });

  it("can remove a category and make another the main one", () => {
    const out = form({ mode: "edit", initial: detail("e"), initialCategories: [{ id: "e", isPrimary: true }, { id: "m", isPrimary: false }] });
    expect(out).toContain('aria-label="Remove Electronics"');
    expect(out).toContain('aria-label="Remove Electronics › Mobiles"');
    expect(out).toContain('aria-label="Make Electronics › Mobiles the main category"');
    expect(out).not.toContain('aria-label="Make Electronics the main category"');
  });

  it("shows a root category and a deeply nested one", () => {
    const out = form({ mode: "edit", initial: detail("g"), initialCategories: [{ id: "g", isPrimary: true }, { id: "e", isPrimary: false }] });
    expect(out).toContain("Electronics › Mobiles › Android › Samsung › Galaxy S");
    expect(out).toContain('title="Electronics"');
  });

  it("tags an inactive category", () => {
    const out = form({ mode: "edit", initial: detail("l"), initialCategories: [{ id: "l", isPrimary: true }] });
    expect(out).toContain("Electronics › Laptops");
    expect(out).toContain("Inactive");
  });

  it("falls back to the product's main category when the API lists none, so it is not shown as uncategorised", () => {
    const out = form({ mode: "edit", initial: detail("m"), initialCategories: [] });
    expect(out).toContain("1 selected");
    expect(out).toContain('title="Electronics › Mobiles"');
    expect(out).not.toContain("Uncategorised");
  });

  it("keeps a chip for a category it cannot find, so the user can remove it", () => {
    const out = form({ mode: "edit", initial: detail("zzz"), initialCategories: [{ id: "zzz", isPrimary: true }] });
    expect(out).toContain("Unknown category");
    expect(out).toContain('aria-label="Remove Unknown category"');
  });

  it("shows no retry alert until a save has failed", () => {
    expect(form()).not.toContain("Retry saving categories");
  });
});

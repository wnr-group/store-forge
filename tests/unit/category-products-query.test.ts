import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, isFiltered, PAGE_SIZE, parseCategoryProductsQuery, toCategoryProductsApiQuery, viewToParams } from "@/lib/categories/products-query";

describe("parseCategoryProductsQuery", () => {
  it("starts from the defaults when the address has no filters", () => {
    expect(parseCategoryProductsQuery({})).toEqual({ view: DEFAULT_VIEW, notices: [] });
  });

  it("reads every filter", () => {
    const { view, notices } = parseCategoryProductsQuery({ q: " phone ", sku: "PX-", status: "active", stock: "low", min: "10", max: "99.50", sort: "price", dir: "asc", sub: "1", page: "3" });
    expect(view).toEqual({ page: 3, q: "phone", sku: "PX-", status: "active", stock: "low", min: "10", max: "99.50", sort: "price", dir: "asc", sub: true });
    expect(notices).toEqual([]);
  });

  it("falls back to the default for a value that is not allowed", () => {
    const { view } = parseCategoryProductsQuery({ status: "archived", stock: "plenty", sort: "colour", dir: "up", sub: "yes", page: "0" });
    expect(view).toMatchObject({ status: "all", stock: "all", sort: "created", dir: "desc", sub: false, page: 1 });
    expect(parseCategoryProductsQuery({ page: "abc" }).view.page).toBe(1);
    expect(parseCategoryProductsQuery({ page: "100001" }).view.page).toBe(1);
    expect(parseCategoryProductsQuery({ page: "-4" }).view.page).toBe(1);
  });

  it("takes the first value when a parameter is repeated, and cuts overlong text", () => {
    expect(parseCategoryProductsQuery({ q: ["a", "b"] }).view.q).toBe("a");
    expect(parseCategoryProductsQuery({ q: "x".repeat(300) }).view.q).toHaveLength(100);
    expect(parseCategoryProductsQuery({ sku: "y".repeat(300) }).view.sku).toHaveLength(64);
  });

  it("accepts sub=true as well as sub=1", () => {
    expect(parseCategoryProductsQuery({ sub: "true" }).view.sub).toBe(true);
    expect(parseCategoryProductsQuery({ sub: "0" }).view.sub).toBe(false);
  });

  it("ignores a price that is not a plain amount, says so, and keeps the other filters", () => {
    const { view, notices } = parseCategoryProductsQuery({ min: "abc", max: "20", status: "draft", q: "tee" });
    expect(view).toMatchObject({ min: "", max: "20", status: "draft", q: "tee" });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/lowest price "abc" was ignored/);
  });

  it.each(["-5", "1e3", "1,5", "10.12345", "1234567890123", "$10", "."])("rejects the price %s", (bad) => {
    const { view, notices } = parseCategoryProductsQuery({ max: bad });
    expect(view.max).toBe("");
    expect(notices[0]).toMatch(/highest price/);
  });

  it("accepts whole amounts and amounts with up to four decimals", () => {
    expect(parseCategoryProductsQuery({ min: "0", max: "1234.5678" })).toMatchObject({ view: { min: "0", max: "1234.5678" }, notices: [] });
  });

  it("ignores both prices, and says so, when the lowest is above the highest", () => {
    const { view, notices } = parseCategoryProductsQuery({ min: "50", max: "10", sku: "A" });
    expect(view).toMatchObject({ min: "", max: "", sku: "A" });
    expect(notices).toEqual(["The price range was ignored: the lowest price is higher than the highest."]);
  });

  it("accepts equal prices", () => {
    expect(parseCategoryProductsQuery({ min: "10", max: "10.00" })).toMatchObject({ view: { min: "10", max: "10.00" }, notices: [] });
  });
});

describe("toCategoryProductsApiQuery", () => {
  it("uses the API's names and leaves out empty filters", () => {
    expect(toCategoryProductsApiQuery(DEFAULT_VIEW)).toEqual({
      page: 1,
      limit: PAGE_SIZE,
      search: undefined,
      sku: undefined,
      include_descendants: "false",
      status: "all",
      stock_status: "all",
      min_price: undefined,
      max_price: undefined,
      sort_by: "createdAt",
      sort_order: "desc",
    });
  });

  it("maps each filter, the sort and the subcategory switch", () => {
    const q = toCategoryProductsApiQuery({ page: 2, q: "tee", sku: "TE", status: "active", stock: "out", min: "5", max: "9.99", sort: "stock", dir: "asc", sub: true });
    expect(q).toMatchObject({ page: 2, search: "tee", sku: "TE", include_descendants: "true", status: "active", stock_status: "out", min_price: "5", max_price: "9.99", sort_by: "stock", sort_order: "asc" });
    expect(toCategoryProductsApiQuery({ ...DEFAULT_VIEW, sort: "name" }).sort_by).toBe("name");
    expect(toCategoryProductsApiQuery({ ...DEFAULT_VIEW, sort: "created" }).sort_by).toBe("createdAt");
  });
});

describe("viewToParams and isFiltered", () => {
  it("leaves out everything that is at its default, so links stay short", () => {
    expect(viewToParams(DEFAULT_VIEW)).toEqual({ q: undefined, sku: undefined, status: undefined, stock: undefined, min: undefined, max: undefined, sort: undefined, dir: undefined, sub: undefined });
    expect(viewToParams({ ...DEFAULT_VIEW, q: "a", sort: "name", dir: "asc", sub: true, status: "draft" })).toMatchObject({ q: "a", sort: "name", dir: "asc", sub: "1", status: "draft" });
  });

  it("says a list is filtered when a search, SKU, price, status or stock narrows it (not sort or the subcategory switch)", () => {
    expect(isFiltered(DEFAULT_VIEW)).toBe(false);
    expect(isFiltered({ ...DEFAULT_VIEW, sort: "name", dir: "asc", sub: true })).toBe(false);
    for (const over of [{ q: "a" }, { sku: "a" }, { min: "1" }, { max: "1" }, { status: "draft" as const }, { stock: "low" as const }]) expect(isFiltered({ ...DEFAULT_VIEW, ...over })).toBe(true);
  });
});

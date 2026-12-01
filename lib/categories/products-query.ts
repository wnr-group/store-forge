/**
 * The filters of the products of a category, as they live in the page URL (`?q=&sku=&status=&stock=&min=&max=&sort=&dir=&sub=1&page=`),
 * and how they become the API's query. Pure: no React, no I/O. The API validates every value again on its own.
 */

export const PAGE_SIZE = 20;
export const PRICE_PATTERN = /^\d{1,12}(\.\d{1,4})?$/;

const STATUSES = ["all", "active", "draft"] as const;
const STOCKS = ["all", "in", "low", "out", "untracked"] as const;
const SORTS = ["created", "name", "price", "sku", "stock"] as const;

export type CategoryProductsView = {
  page: number;
  q: string;
  sku: string;
  status: (typeof STATUSES)[number];
  stock: (typeof STOCKS)[number];
  /** Plain decimal text in the store currency, or "" for none. */
  min: string;
  max: string;
  sort: (typeof SORTS)[number];
  dir: "asc" | "desc";
  /** Also list the products of the categories inside this one. */
  sub: boolean;
};

export const DEFAULT_VIEW: CategoryProductsView = { page: 1, q: "", sku: "", status: "all", stock: "all", min: "", max: "", sort: "created", dir: "desc", sub: false };

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const oneOf = <T extends string>(allowed: readonly T[], value: string | undefined, fallback: T): T => (value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : fallback);

/**
 * Reads the URL. Anything that is not valid falls back to its default. A price that is not a plain amount, or a lowest price above
 * the highest, is ignored and reported in `notices` so the page can say so, while every other filter still applies.
 */
export function parseCategoryProductsQuery(raw: Raw): { view: CategoryProductsView; notices: string[] } {
  const notices: string[] = [];
  const page = Number.parseInt(first(raw.page) ?? "", 10);
  let min = (first(raw.min) ?? "").trim();
  let max = (first(raw.max) ?? "").trim();
  if (min && !PRICE_PATTERN.test(min)) {
    notices.push(`The lowest price "${min.slice(0, 20)}" was ignored: use a plain amount like 10 or 10.50.`);
    min = "";
  }
  if (max && !PRICE_PATTERN.test(max)) {
    notices.push(`The highest price "${max.slice(0, 20)}" was ignored: use a plain amount like 10 or 10.50.`);
    max = "";
  }
  if (min && max && Number(min) > Number(max)) {
    notices.push("The price range was ignored: the lowest price is higher than the highest.");
    min = "";
    max = "";
  }
  const sub = first(raw.sub);
  return {
    view: {
      page: Number.isFinite(page) && page >= 1 && page <= 100_000 ? page : 1,
      q: (first(raw.q) ?? "").trim().slice(0, 100),
      sku: (first(raw.sku) ?? "").trim().slice(0, 64),
      status: oneOf(STATUSES, first(raw.status), "all"),
      stock: oneOf(STOCKS, first(raw.stock), "all"),
      min,
      max,
      sort: oneOf(SORTS, first(raw.sort), "created"),
      dir: oneOf(["asc", "desc"] as const, first(raw.dir), "desc"),
      sub: sub === "1" || sub === "true",
    },
    notices,
  };
}

/** What `GET /categories/:id/products` expects (its parameter names are the specification's). Empty filters are left out. */
export type CategoryProductsApiQuery = {
  page: number;
  limit: number;
  search?: string;
  sku?: string;
  include_descendants: "true" | "false";
  status: string;
  stock_status: string;
  min_price?: string;
  max_price?: string;
  sort_by: "name" | "price" | "sku" | "stock" | "createdAt";
  sort_order: "asc" | "desc";
};

export function toCategoryProductsApiQuery(view: CategoryProductsView, limit = PAGE_SIZE): CategoryProductsApiQuery {
  return {
    page: view.page,
    limit,
    search: view.q || undefined,
    sku: view.sku || undefined,
    include_descendants: view.sub ? "true" : "false",
    status: view.status,
    stock_status: view.stock,
    min_price: view.min || undefined,
    max_price: view.max || undefined,
    sort_by: view.sort === "created" ? "createdAt" : view.sort,
    sort_order: view.dir,
  };
}

/** The view as URL parameters, leaving out everything that is at its default (so links stay short and `page` is dropped on a change). */
export function viewToParams(view: Partial<CategoryProductsView>): Record<string, string | undefined> {
  return {
    q: view.q || undefined,
    sku: view.sku || undefined,
    status: view.status && view.status !== "all" ? view.status : undefined,
    stock: view.stock && view.stock !== "all" ? view.stock : undefined,
    min: view.min || undefined,
    max: view.max || undefined,
    sort: view.sort && view.sort !== "created" ? view.sort : undefined,
    dir: view.dir && view.dir !== "desc" ? view.dir : undefined,
    sub: view.sub ? "1" : undefined,
  };
}

/** True when anything narrows the list (what separates "this category is empty" from "nothing matches"). */
export function isFiltered(view: CategoryProductsView): boolean {
  return Boolean(view.q || view.sku || view.min || view.max) || view.status !== "all" || view.stock !== "all";
}

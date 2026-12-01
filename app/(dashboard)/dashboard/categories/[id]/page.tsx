import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { PackageOpen, SearchX } from "lucide-react";
import { z } from "zod";
import { AddProductsButton } from "@/components/categories/add-products-dialog";
import { CategoryDetailHeader } from "@/components/categories/category-detail-header";
import { CategoryProductFilters } from "@/components/categories/category-product-filters";
import { CategoryProductTable } from "@/components/categories/category-product-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFilters } from "@/components/shared/list-filters";
import { Pagination } from "@/components/shared/pagination";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/app";
import { canDeleteCatalog, canManageCatalog } from "@/lib/auth/permissions";
import { isFiltered, parseCategoryProductsQuery, viewToParams } from "@/lib/categories/products-query";
import { AppError } from "@/lib/errors";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { getCategory, getCategoryBreadcrumb, getCategoryTree, listCategories, listCategoryProducts } from "@/services/category.service";

export const metadata: Metadata = { title: "Category" };

/** A category that does not exist (or belongs to another organization) is the API's NOT_FOUND; the page turns that into one 404, below. */
const orNull = <T,>(promise: Promise<T>): Promise<T | null> =>
  promise.catch((error: unknown) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  });

/**
 * One category: its path, picture and status, how many products it holds (itself, and with everything inside it), its subcategories,
 * and a list of its products. The list is URL-driven like the other lists: search, filters, sort, page and the "include
 * subcategories" switch all live in the address, and the server returns just the page asked for.
 */
export default async function CategoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { view, notices } = parseCategoryProductsQuery(await searchParams);
  const { active, store } = await requireWorkspaceCan("catalog:view");
  const canManage = canManageCatalog(active);
  const canDelete = canDeleteCatalog(active);
  const currency = store?.currency ?? "INR";

  const [category, crumb, branch, page, everyCategory] = await Promise.all([
    getCategory(id),
    orNull(getCategoryBreadcrumb(id)),
    orNull(getCategoryTree(id)),
    orNull(listCategoryProducts(id, view)),
    // Only members who can edit or delete need the flat list (the form's parent choice, "Add to categories", and where the contents of a deleted category go).
    canManage || canDelete ? listCategories() : Promise.resolve([]),
  ]);
  if (!category || !page) notFound();

  const here = `${ROUTES.categories}/${id}`;
  const subcategories = branch?.[0]?.children ?? [];
  const pickerRows = everyCategory.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, isActive: c.isActive, displayOrder: c.displayOrder }));
  const filtered = isFiltered(view);
  const onlyInSubcategories = page.total === 0 && !filtered && !view.sub && page.totalCount > 0;

  return (
    <>
      <Breadcrumb className="mb-3">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={ROUTES.categories} />}>All categories</BreadcrumbLink>
          </BreadcrumbItem>
          {(crumb ?? []).map((c, i, all) => (
            <Fragment key={c.id}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>{i === all.length - 1 ? <BreadcrumbPage>{c.name}</BreadcrumbPage> : <BreadcrumbLink render={<Link href={`${ROUTES.categories}/${c.id}`} />}>{c.name}</BreadcrumbLink>}</BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      <CategoryDetailHeader category={category} rows={pickerRows} canManage={canManage} canDelete={canDelete} />

      <dl className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border bg-card p-3">
          <dt className="text-xs text-muted-foreground">In this category</dt>
          <dd className="text-2xl font-semibold tabular-nums">{page.directCount}</dd>
        </div>
        <div className="rounded-lg border bg-card p-3">
          <dt className="text-xs text-muted-foreground">Including subcategories</dt>
          <dd className="text-2xl font-semibold tabular-nums">{page.totalCount}</dd>
        </div>
      </dl>

      {subcategories.length > 0 ? (
        <nav aria-label="Subcategories" className="mb-5">
          <h2 className="mb-2 text-sm font-semibold">Subcategories</h2>
          <ul className="flex flex-wrap gap-2">
            {subcategories.map((s) => (
              <li key={s.id}>
                <Link href={`${ROUTES.categories}/${s.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {s.name}
                  <span className="text-xs text-muted-foreground tabular-nums">{s.productCount}</span>
                  {!s.isActive ? <span className="text-xs text-muted-foreground">Inactive</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Products</h2>
        {canManage ? <AddProductsButton categoryId={id} categoryName={category.name} currency={currency} /> : null}
      </div>

      {notices.length > 0 ? (
        <div role="status" className="mb-3 space-y-1 rounded-lg border border-warning/35 bg-warning/15 px-3 py-2 text-sm text-warning-text">
          {notices.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      ) : null}

      {page.total === 0 && !filtered ? (
        onlyInSubcategories ? (
          <EmptyState
            icon={PackageOpen}
            title="No products are in this category itself"
            description={`${page.totalCount} ${page.totalCount === 1 ? "product is" : "products are"} in its subcategories.`}
            action={
              <Link href={`${here}?sub=1`} className={buttonVariants({ variant: "outline" })}>
                Include subcategories
              </Link>
            }
          />
        ) : (
          <EmptyState icon={PackageOpen} title="No products in this category yet" description="Add existing products to it, or choose this category when you create or edit a product." />
        )
      ) : (
        <>
          <ListFilters
            searchPlaceholder="Search by name or SKU"
            filters={[
              { key: "status", label: "Status", options: [{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "draft", label: "Draft" }] },
              {
                key: "stock",
                label: "Inventory",
                options: [
                  { value: "all", label: "Any stock" },
                  { value: "in", label: "In stock" },
                  { value: "low", label: "Low stock" },
                  { value: "out", label: "Out of stock" },
                  { value: "untracked", label: "Not tracked" },
                ],
              },
            ]}
            sortOptions={[
              { value: "created:desc", label: "Newest first" },
              { value: "created:asc", label: "Oldest first" },
              { value: "name:asc", label: "Name A–Z" },
              { value: "name:desc", label: "Name Z–A" },
              { value: "price:asc", label: "Price: low to high" },
              { value: "price:desc", label: "Price: high to low" },
              { value: "sku:asc", label: "SKU A–Z" },
              { value: "stock:asc", label: "Stock: low to high" },
              { value: "stock:desc", label: "Stock: high to low" },
            ]}
          />
          <CategoryProductFilters currency={currency} />
          {page.items.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No products match"
              description="Try a different search or clear the filters."
              action={
                <Link href={here} className={buttonVariants({ variant: "outline" })}>
                  Clear filters
                </Link>
              }
            />
          ) : (
            <>
              <CategoryProductTable rows={page.items} categoryId={id} categoryName={category.name} currency={currency} canManage={canManage} categories={pickerRows} />
              <Pagination page={page.page} pageSize={page.pageSize} total={page.total} basePath={here} params={viewToParams(view)} />
            </>
          )}
        </>
      )}
    </>
  );
}

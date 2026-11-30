import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { canDeleteCatalog } from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { listCategories } from "@/services/category.service";
import { listCollections } from "@/services/collection.service";
import { getProductCategories } from "@/services/product-category.service";
import { getProduct } from "@/services/product.service";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { active, store } = await requireWorkspaceCan("catalog:view");
  // Tenant-scoped lookup: an id from another merchant simply returns null (and RLS would hide it anyway).
  const [product, categories, collections, assigned] = await Promise.all([
    getProduct(id),
    listCategories(),
    listCollections(),
    // The categories the product is in. A product that does not exist is handled just below; any other failure is a real one.
    getProductCategories(id).catch((error: unknown) => {
      if (error instanceof AppError && error.code === "NOT_FOUND") return [];
      throw error;
    }),
  ]);
  if (!product) notFound();

  return (
    <>
      <PageHeader
        title={product.product.name}
        description={`/${product.product.slug}`}
        actions={<StatusBadge tone={product.product.status === "active" ? "active" : "draft"}>{product.product.status === "active" ? "Active" : "Draft"}</StatusBadge>}
      />
      <ProductForm
        key={product.product.updatedAt.toISOString()}
        mode="edit"
        currency={store?.currency ?? "INR"}
        initial={product}
        categories={categories.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, isActive: c.isActive, displayOrder: c.displayOrder }))}
        initialCategories={assigned.map((a) => ({ id: a.id, isPrimary: a.isPrimary }))}
        collections={collections.map((c) => ({ id: c.id, name: c.name }))}
        canDelete={canDeleteCatalog(active)}
      />
    </>
  );
}

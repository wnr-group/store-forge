"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderPlus, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addProductsToCategoriesAction, removeProductsFromCategoryAction } from "@/app/(dashboard)/dashboard/categories/actions";
import { CategoryMultiSelect } from "@/components/categories/category-multi-select";
import { StockCell, Thumb } from "@/components/products/product-cells";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROUTES } from "@/config/app";
import type { PickerCategory } from "@/lib/categories/picker";
import { EMPTY_SELECTION, orderedIds, type Selection } from "@/lib/categories/selection";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CategoryProductRow } from "@/services/category.service";

type Props = {
  rows: CategoryProductRow[];
  categoryId: string;
  categoryName: string;
  currency: string;
  canManage: boolean;
  /** Every category, for "Add to categories". */
  categories: PickerCategory[];
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Says whether a product is in this category itself, or is listed only because it is in a subcategory. */
function Origin({ row }: { row: CategoryProductRow }) {
  return row.isDirect ? <StatusBadge tone="active">In this category</StatusBadge> : <StatusBadge tone="neutral">From a subcategory</StatusBadge>;
}

/**
 * The products of a category: a table (cards on a phone) with selection, and for members who can edit the catalog a bulk bar to put
 * the selected products in more categories or take them out of this one. Products listed only through a subcategory are not in this
 * category itself, so they cannot be taken out of it here.
 */
export function CategoryProductTable({ rows, categoryId, categoryName, currency, canManage, categories }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [removal, setRemoval] = useState<{ ids: string[]; label: string } | null>(null);
  const [adding, setAdding] = useState(false);

  const selectedRows = rows.filter((r) => selected.has(r.id));
  const removable = selectedRows.filter((r) => r.isDirect).map((r) => r.id);
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const toggleAll = (on: boolean) => setSelected(on ? new Set(rows.map((r) => r.id)) : new Set());

  return (
    <>
      {selectedRows.length > 0 && canManage ? (
        <div role="region" aria-label="Bulk actions" className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm shadow-xs">
          <span className="font-medium tabular-nums">{selectedRows.length} selected</span>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <FolderPlus aria-hidden /> Add to categories
          </Button>
          <Button size="sm" variant="outline" disabled={removable.length === 0} onClick={() => setRemoval({ ids: removable, label: plural(removable.length, "product", "products") })} title={removable.length === 0 ? "None of the selected products is in this category itself" : undefined}>
            <Trash2 aria-hidden /> Remove from this category
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      ) : null}

      {/* Desktop / tablet: table */}
      <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {canManage ? (
                <TableHead className="w-10">
                  <Checkbox checked={allSelected} onCheckedChange={(c) => toggleAll(c === true)} aria-label="Select all products on this page" />
                </TableHead>
              ) : null}
              <TableHead>Product</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Inventory</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="hidden lg:table-cell">In this category</TableHead>
              <TableHead className="w-10">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} data-state={selected.has(r.id) ? "selected" : undefined} className="group">
                {canManage ? (
                  <TableCell>
                    <Checkbox checked={selected.has(r.id)} onCheckedChange={(c) => toggle(r.id, c === true)} aria-label={`Select ${r.name}`} />
                  </TableCell>
                ) : null}
                <TableCell>
                  <Link href={`${ROUTES.products}/${r.id}`} className="flex items-center gap-3 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Thumb path={r.imagePath} name={r.name} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium group-hover:text-primary">{r.name}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">{r.sku ? r.sku : r.hasVariants ? "Multiple SKUs" : "No SKU"}</span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell>
                  <StatusBadge tone={r.status === "active" ? "active" : "draft"}>{r.status === "active" ? "Active" : "Draft"}</StatusBadge>
                </TableCell>
                <TableCell>
                  <StockCell row={r} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.hasVariants ? "From " : ""}
                  {formatMoney(r.priceMinor, currency)}
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <Origin row={r} />
                </TableCell>
                <TableCell>
                  <RowMenu row={r} canManage={canManage} onRemove={() => setRemoval({ ids: [r.id], label: `"${r.name}"` })} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile: cards */}
      <ul className="space-y-2 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start gap-3 rounded-lg border bg-card p-3">
            {canManage ? <Checkbox className="mt-1" checked={selected.has(r.id)} onCheckedChange={(c) => toggle(r.id, c === true)} aria-label={`Select ${r.name}`} /> : null}
            <Link href={`${ROUTES.products}/${r.id}`} className="flex min-w-0 flex-1 items-start gap-3">
              <Thumb path={r.imagePath} name={r.name} />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block truncate text-sm font-medium">{r.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <StatusBadge tone={r.status === "active" ? "active" : "draft"}>{r.status === "active" ? "Active" : "Draft"}</StatusBadge>
                  <span className="tabular-nums">
                    {r.hasVariants ? "From " : ""}
                    {formatMoney(r.priceMinor, currency)}
                  </span>
                </span>
                <span className="block text-xs">
                  <StockCell row={r} />
                </span>
                {!r.isDirect ? (
                  <span className="block text-xs">
                    <Origin row={r} />
                  </span>
                ) : null}
              </span>
            </Link>
            <RowMenu row={r} canManage={canManage} onRemove={() => setRemoval({ ids: [r.id], label: `"${r.name}"` })} />
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={removal !== null}
        onOpenChange={(o) => !o && setRemoval(null)}
        title={`Remove ${removal?.label ?? ""} from ${categoryName}?`}
        description="The products are not deleted, and they stay in their other categories."
        confirmLabel="Remove from category"
        successMessage="Removed from this category"
        onConfirm={async () => {
          const res = await removeProductsFromCategoryAction(categoryId, removal?.ids ?? []);
          if (res.ok) {
            setSelected(new Set());
            router.refresh();
          }
          return res;
        }}
      />

      {adding ? (
        <AddToCategoriesDialog
          productIds={selectedRows.map((r) => r.id)}
          categories={categories}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            setSelected(new Set());
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

/** Puts the selected products in more categories (they keep the ones they are in). */
function AddToCategoriesDialog({ productIds, categories, onClose, onDone }: { productIds: string[]; categories: PickerCategory[]; onClose: () => void; onDone: () => void }) {
  const [choice, setChoice] = useState<Selection>(EMPTY_SELECTION);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const chosen = orderedIds(choice);

  const add = () =>
    startTransition(async () => {
      const res = await addProductsToCategoriesAction(productIds, chosen);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const changed = res.data?.updated ?? 0;
      toast.success(changed === 0 ? "They were already in those categories" : `${plural(changed, "product", "products")} added to ${plural(chosen.length, "category", "categories")}`);
      onDone();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add {plural(productIds.length, "product", "products")} to categories</DialogTitle>
          <DialogDescription>They stay in the categories they are in now. If a product has no main category, the first one you choose becomes it.</DialogDescription>
        </DialogHeader>
        <CategoryMultiSelect id="bulk-categories" rows={categories} value={choice} onChange={setChoice} disabled={pending} />
        {error ? (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" onClick={add} disabled={pending || chosen.length === 0}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null} {pending ? "Adding…" : "Add to categories"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RowMenu({ row, canManage, onRemove }: { row: CategoryProductRow; canManage: boolean; onRemove: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))} aria-label={`Actions for ${row.name}`}>
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem render={<Link href={`${ROUTES.products}/${row.id}`} />}>
          <Pencil aria-hidden /> {canManage ? "Edit product" : "View product"}
        </DropdownMenuItem>
        {canManage && row.isDirect ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              <Trash2 aria-hidden /> Remove from this category
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

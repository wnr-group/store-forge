"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PackagePlus, Search } from "lucide-react";
import { toast } from "sonner";
import { addProductsToCategoryAction, searchProductsToAddAction, type ProductToAdd } from "@/app/(dashboard)/dashboard/categories/actions";
import { Thumb } from "@/components/products/product-cells";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";

type Props = { categoryId: string; categoryName: string; currency: string };

/**
 * "Add products": search the store's products that are not in this category yet, tick some, and add them. The list comes from the
 * server (one page, by name, already without the products that are in the category), so only a search narrows it down.
 */
export function AddProductsButton({ categoryId, categoryName, currency }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PackagePlus aria-hidden /> Add products
      </Button>
      {open ? (
        <AddProductsDialog
          categoryId={categoryId}
          categoryName={categoryName}
          currency={currency}
          onClose={() => setOpen(false)}
          onAdded={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

function AddProductsDialog({ categoryId, categoryName, currency, onClose, onAdded }: Props & { onClose: () => void; onAdded: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductToAdd[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Map<string, ProductToAdd>>(new Map());
  const [pending, startTransition] = useTransition();
  // Only the answer to the latest search is shown: a slower, older one must not replace it.
  const latest = useRef(0);

  useEffect(() => {
    const ticket = ++latest.current;
    const timer = setTimeout(async () => {
      const res = await searchProductsToAddAction(categoryId, query);
      if (ticket !== latest.current) return;
      if (res.ok) {
        setResults(res.data ?? []);
        setError(null);
      } else {
        setError(res.error);
        setResults([]);
      }
    }, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [categoryId, query]);

  const toggle = (p: ProductToAdd, on: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (on) next.set(p.id, p);
      else next.delete(p.id);
      return next;
    });

  const add = () =>
    startTransition(async () => {
      const res = await addProductsToCategoryAction(categoryId, [...selected.keys()]);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const added = res.data?.added ?? 0;
      toast.success(added === 1 ? "1 product added" : `${added} products added`);
      onAdded();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add products to {categoryName}</DialogTitle>
          <DialogDescription>Products that are already in this category are not listed. They keep their other categories.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or SKU" aria-label="Search products to add" className="pl-8" autoFocus />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        ) : null}
        <div className="max-h-80 overflow-y-auto rounded-lg border" aria-busy={results === null}>
          {results === null ? (
            <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Loading products…
            </p>
          ) : results.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">{query ? "No product matches that search." : "Every product is already in this category."}</p>
          ) : (
            <ul className="divide-y">
              {results.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/40">
                    <Checkbox checked={selected.has(p.id)} onCheckedChange={(c) => toggle(p, c === true)} disabled={pending} aria-label={`Add ${p.name}`} />
                    <Thumb path={p.imagePath} name={p.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">{p.sku ?? (p.hasVariants ? "Multiple SKUs" : "No SKU")}</span>
                    </span>
                    <StatusBadge tone={p.status === "active" ? "active" : "draft"}>{p.status === "active" ? "Active" : "Draft"}</StatusBadge>
                    <span className="hidden w-24 text-right tabular-nums sm:block">{p.hasVariants ? "From " : ""}{formatMoney(p.priceMinor, currency)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        {results && results.length >= 20 ? <p className="text-xs text-muted-foreground">Showing the first 20 matches. Search to find others.</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" onClick={add} disabled={pending || selected.size === 0}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null} {pending ? "Adding…" : selected.size === 0 ? "Add products" : `Add ${selected.size} ${selected.size === 1 ? "product" : "products"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

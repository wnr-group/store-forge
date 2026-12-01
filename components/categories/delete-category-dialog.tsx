"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { deleteCategoryAction, getCategoryDependenciesAction } from "@/app/(dashboard)/dashboard/categories/actions";
import { CategorySelect } from "@/components/categories/category-select";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  childrenExcluded,
  describeResult,
  EMPTY_CHOICE,
  isEmpty,
  isReady,
  needsChildrenChoice,
  needsProductsChoice,
  productsExcluded,
  summarize,
  toDeleteChoice,
  type Dependencies,
  type DeletionChoice,
} from "@/lib/categories/deletion";
import { pathLabel, type PickerCategory } from "@/lib/categories/picker";

type Props = {
  category: { id: string; name: string };
  /** Every category, flat, for choosing where things go. */
  rows: PickerCategory[];
  onClose: () => void;
  /** The category was deleted (and its contents moved). */
  onDeleted: () => void;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The one way to delete a category, used on the category tree and on the category's own page. It asks the API what the category
 * still holds. An empty category is a plain confirmation. Otherwise the admin chooses where its subcategories and its products
 * go, nothing is chosen for them, and Delete only becomes available when every needed choice is made. One request then moves
 * the contents and deletes the category together (one transaction in the API), so there is never a half-finished delete.
 */
export function DeleteCategoryDialog({ category, rows, onClose, onDeleted }: Props) {
  const [deps, setDeps] = useState<Dependencies | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choice, setChoice] = useState<DeletionChoice>(EMPTY_CHOICE);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void getCategoryDependenciesAction(category.id).then((res) => {
      if (!current) return;
      if (res.ok && res.data) {
        setDeps(res.data);
        setLoadError(null);
      } else setLoadError(res.ok ? "Could not read what this category holds." : res.error);
    });
    return () => {
      current = false;
    };
  }, [category.id, attempt]);

  const ready = deps !== null && isReady(deps, choice);
  const summary = deps ? summarize(category.name, deps, choice, (id) => pathLabel(rows, id) || "Unknown category") : "";

  const confirm = () => {
    if (!deps || !ready) return;
    startTransition(async () => {
      setError(null);
      const res = await deleteCategoryAction(category.id, toDeleteChoice(deps, choice));
      if (!res.ok || !res.data) {
        // The dialog stays open with the reason (for example a choice that went stale, or something added meanwhile).
        setError(res.ok ? "The category could not be deleted." : res.error);
        return;
      }
      toast.success(describeResult(res.data));
      onDeleted();
    });
  };

  return (
    <AlertDialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete &quot;{category.name}&quot;?</AlertDialogTitle>
          <AlertDialogDescription>
            {deps === null ? "Checking what is inside this category…" : isEmpty(deps) ? "This category is empty. Deleting it cannot be undone." : "Choose where its contents go. Nothing is deleted except the category itself."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {loadError ? (
          <div role="alert" className="space-y-2 text-sm text-error">
            <p>{loadError}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => (setLoadError(null), setAttempt((n) => n + 1))}>
              Try again
            </Button>
          </div>
        ) : deps === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
          </p>
        ) : (
          <DeletionChoices category={category} rows={rows} deps={deps} choice={choice} onChange={setChoice} disabled={pending} />
        )}

        {summary ? (
          <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
            {summary}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={pending || !ready}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Delete category
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type ChoicesProps = {
  category: { id: string; name: string };
  rows: PickerCategory[];
  deps: Dependencies;
  choice: DeletionChoice;
  onChange: (next: DeletionChoice) => void;
  disabled?: boolean;
};

/** The questions the delete dialog asks: where the subcategories go, and what happens to the products. Only the ones that apply. */
export function DeletionChoices({ category, rows, deps, choice, onChange, disabled }: ChoicesProps) {
  const childrenOut = useMemo(() => childrenExcluded(rows, category.id), [rows, category.id]);
  const productsOut = useMemo(() => productsExcluded(category.id), [category.id]);
  if (isEmpty(deps)) return null;

  return (
    <div className="space-y-4">
      {needsChildrenChoice(deps) ? (
        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="text-sm font-medium">
            Its {plural(deps.childCount, "subcategory", "subcategories")}
            <span className="ml-1 font-normal text-muted-foreground">(they are not deleted)</span>
          </legend>
          <Radio name="children" checked={choice.children === "root"} onChange={() => onChange({ ...choice, children: "root" })} label="Move to the top level" />
          <Radio name="children" checked={choice.children === "category"} onChange={() => onChange({ ...choice, children: "category" })} label="Move into another category">
            {choice.children === "category" ? (
              <CategorySelect id="delete-children-target" rows={rows} value={choice.childrenTarget} onChange={(id) => onChange({ ...choice, childrenTarget: id })} excluded={childrenOut} noneLabel="Choose a category…" disabled={disabled} />
            ) : null}
          </Radio>
        </fieldset>
      ) : null}

      {needsProductsChoice(deps) ? (
        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="text-sm font-medium">
            Its {plural(deps.productCount, "product", "products")}
            <span className="ml-1 font-normal text-muted-foreground">(they are not deleted)</span>
          </legend>
          <Radio
            name="products"
            checked={choice.products === "none"}
            onChange={() => onChange({ ...choice, products: "none" })}
            label="Only take them out of this category"
            hint={deps.uncategorisedIfRemoved > 0 ? `${plural(deps.uncategorisedIfRemoved, "product is", "products are")} in no other category and would have none.` : "They are all in other categories too."}
          />
          <Radio name="products" checked={choice.products === "category"} onChange={() => onChange({ ...choice, products: "category" })} label="Move them to another category">
            {choice.products === "category" ? (
              <CategorySelect id="delete-products-target" rows={rows} value={choice.productsTarget} onChange={(id) => onChange({ ...choice, productsTarget: id })} excluded={productsOut} noneLabel="Choose a category…" disabled={disabled} />
            ) : null}
          </Radio>
        </fieldset>
      ) : null}
    </div>
  );
}

function Radio({ name, checked, onChange, label, hint, children }: { name: string; checked: boolean; onChange: () => void; label: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 size-4 accent-primary" />
        <span>
          <span className="block">{label}</span>
          {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
        </span>
      </label>
      {children ? <div className="pl-6">{children}</div> : null}
    </div>
  );
}

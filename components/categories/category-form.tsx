"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { saveCategoryAction } from "@/app/(dashboard)/dashboard/categories/actions";
import { CategorySelect } from "@/components/categories/category-select";
import { ImageUploader, type ImageItem } from "@/components/products/image-uploader";
import { useReportFormState, type FormState } from "@/components/shared/embedded-form";
import { FieldLabel } from "@/components/shared/field-label";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { descendantIds } from "@/lib/categories/hierarchy";
import { useFormErrors } from "@/lib/forms/use-form-errors";
import { slugify } from "@/lib/utils/slug";
import { uuid } from "@/lib/utils/uuid";
import { CATEGORY_ORDER_MAX, categoryInputSchema } from "@/lib/validations/catalog";

export type CategoryDraft = {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  parentId: string;
  displayOrder: number;
  isActive: boolean;
  /** Storage path of the saved image. */
  imagePath: string | null;
};
export const blankCategory: CategoryDraft = { id: null, name: "", slug: "", description: "", parentId: "", displayOrder: 0, isActive: true, imagePath: null };

/** The categories the parent selector is built from (any row of the category list has these). */
export type CategoryChoice = { id: string; name: string; parentId: string | null; isActive?: boolean; displayOrder?: number };

type Props = {
  /** What the form starts with: a blank category, a new subcategory (a parent set) or an existing category to edit. */
  initial: CategoryDraft;
  rows: CategoryChoice[];
  onSaved: () => void;
  onCancel: () => void;
  /** For a dialog that asks before it closes over unsaved changes. */
  onStateChange?: (state: FormState) => void;
};

/**
 * The category form of the Categories page, as one component: the page's dialog and the theme editor both show this, so the
 * fields, the validation (`categoryInputSchema`) and the server action (`saveCategoryAction`) are the same everywhere. It lays out
 * its own fields and a Cancel / Save footer; the dialog around it supplies the title.
 *
 * A new category gets its id here, in the browser, so its image can be uploaded into `{tenant}/categories/{id}/` before the
 * category exists (the same way collections work). The API checks the file really is there when the category is saved.
 */
export function CategoryForm({ initial, rows, onSaved, onCancel, onStateChange }: Props) {
  const editing = Boolean(initial.id);
  const [id] = useState(() => initial.id ?? uuid());
  const [v, setV] = useState({ name: initial.name, slug: initial.slug, description: initial.description, parentId: initial.parentId, order: String(initial.displayOrder), isActive: initial.isActive });
  const [image, setImage] = useState<ImageItem[]>(
    initial.imagePath ? [{ key: "existing", path: initial.imagePath, altText: null, progress: 100, status: "done", saved: true }] : [],
  );
  const { errors, formError, pending, validate, validateField, clear, fail, submit } = useFormErrors();
  const uploading = image.some((i) => i.status === "uploading");
  const savedImage = image.find((i) => i.status === "done" && i.path)?.path ?? null;

  const payload = () => ({
    name: v.name,
    slug: v.slug.trim() || undefined,
    description: v.description,
    parentId: v.parentId || null,
    // An empty box means 0; anything that is not a whole number is reported by the schema.
    displayOrder: v.order.trim() === "" ? 0 : Number(v.order),
    isActive: v.isActive,
    imagePath: savedImage,
  });
  const change = (patch: Partial<typeof v>, field: string) => {
    setV((prev) => ({ ...prev, ...patch }));
    clear(field);
  };
  const blur = (field: string) => () => validateField(categoryInputSchema, payload(), field);

  const dirty =
    v.name !== initial.name ||
    v.slug !== initial.slug ||
    v.description !== initial.description ||
    v.parentId !== initial.parentId ||
    v.order !== String(initial.displayOrder) ||
    v.isActive !== initial.isActive ||
    savedImage !== initial.imagePath ||
    uploading;
  useReportFormState(onStateChange, dirty, pending);

  const save = () => {
    const body = payload();
    if (!validate(categoryInputSchema, body)) return;
    if (image.some((i) => i.status === "error")) {
      fail({ ok: false, error: "Remove the image that failed to upload, or upload it again." });
      return;
    }
    submit(async () => {
      const res = await saveCategoryAction(editing ? "edit" : "create", id, body);
      if (!res.ok) {
        fail(res);
        return;
      }
      toast.success(editing ? "Category updated" : "Category created");
      onSaved();
    });
  };

  // Any category can be the parent, at any depth. Not the category itself or anything inside it: that would be a loop.
  const excluded = useMemo(() => (editing ? new Set([id, ...descendantIds(rows, id)]) : new Set<string>()), [editing, id, rows]);
  const suggestion = editing ? "" : slugify(v.name);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-3"
      noValidate
    >
      {formError ? <p role="alert" className="text-sm text-error">{formError}</p> : null}
      <FormField id="cat-name" label="Category name" required error={errors.name}>
        <Input id="cat-name" value={v.name} onChange={(e) => change({ name: e.target.value }, "name")} onBlur={blur("name")} aria-invalid={Boolean(errors.name)} aria-describedby="cat-name-msg" aria-required autoFocus disabled={pending} />
      </FormField>
      <div className="space-y-1.5">
        <FieldLabel label="Image" optional />
        <ImageUploader value={image} onChange={setImage} scope="category" purpose="category" ownerId={id} max={1} single disabled={pending} label="Category image" />
        <p id="cat-image-msg" role={errors.imagePath ? "alert" : undefined} className={errors.imagePath ? "text-xs text-error" : "text-xs text-muted-foreground"}>
          {errors.imagePath ?? "Shown with the category. JPEG, PNG or WebP, up to 5 MB."}
        </p>
      </div>
      <FormField id="cat-parent" label="Parent category" optional error={errors.parentId} hint={editing ? "Leave empty for a top-level category. Its subcategories move with it." : "Leave empty for a top-level category. Search by name, or browse level by level."}>
        <CategorySelect id="cat-parent" rows={rows} value={v.parentId} onChange={(parentId) => change({ parentId }, "parentId")} excluded={excluded} invalid={Boolean(errors.parentId)} describedBy="cat-parent-msg" disabled={pending} />
      </FormField>
      <FormField id="cat-slug" label="Slug" required={editing} optional={!editing} error={errors.slug} hint={editing ? "Lowercase letters, numbers and hyphens." : "Leave blank to use the suggestion. A number is added if it is already taken."}>
        <Input id="cat-slug" value={v.slug} onChange={(e) => change({ slug: e.target.value }, "slug")} onBlur={blur("slug")} placeholder={suggestion || undefined} aria-invalid={Boolean(errors.slug)} aria-describedby="cat-slug-msg" disabled={pending} />
      </FormField>
      <FormField id="cat-desc" label="Description" optional error={errors.description}>
        <Textarea id="cat-desc" rows={3} value={v.description} onChange={(e) => change({ description: e.target.value }, "description")} onBlur={blur("description")} aria-invalid={Boolean(errors.description)} aria-describedby="cat-desc-msg" disabled={pending} />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="cat-order" label="Display order" error={errors.displayOrder} hint="Lower numbers come first. Equal numbers are sorted by name.">
          <Input id="cat-order" type="number" inputMode="numeric" min={0} max={CATEGORY_ORDER_MAX} step={1} value={v.order} onChange={(e) => change({ order: e.target.value }, "displayOrder")} onBlur={blur("displayOrder")} aria-invalid={Boolean(errors.displayOrder)} aria-describedby="cat-order-msg" disabled={pending} />
        </FormField>
        <div className="space-y-1.5">
          <FieldLabel label="Status" htmlFor="cat-active" />
          <label className="flex items-start gap-3 rounded-lg border bg-muted/30 p-2.5 text-sm">
            <Switch id="cat-active" checked={v.isActive} onCheckedChange={(on) => change({ isActive: on }, "isActive")} disabled={pending} aria-label="Active" />
            <span>
              <span className="block font-medium">{v.isActive ? "Active" : "Inactive"}</span>
              <span className="text-xs text-muted-foreground">An inactive category is hidden from shoppers, together with everything inside it.</span>
            </span>
          </label>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>Cancel</Button>
        <Button type="submit" disabled={pending || uploading}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null} {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

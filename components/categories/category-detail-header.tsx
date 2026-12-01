"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FolderPlus, FolderTree, Pencil, Trash2 } from "lucide-react";
import { blankCategory, CategoryForm, type CategoryChoice, type CategoryDraft } from "@/components/categories/category-form";
import { DeleteCategoryDialog } from "@/components/categories/delete-category-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROUTES } from "@/config/app";
import { useReturnFocus } from "@/lib/hooks/use-return-focus";
import { publicImageUrl } from "@/lib/storage/paths";

type Props = {
  category: { id: string; name: string; slug: string; description: string | null; parentId: string | null; imagePath: string | null; displayOrder: number; isActive: boolean };
  /** Every category, flat, for the parent choice of the form. */
  rows: CategoryChoice[];
  canManage: boolean;
  canDelete: boolean;
};

/** The top of a category's page: its picture, name, status, and (for members who can edit) Edit category and Add subcategory in the usual category form. */
export function CategoryDetailHeader({ category, rows, canManage, canDelete }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  const [deleting, setDeleting] = useState(false);
  const finalFocus = useReturnFocus(draft !== null);
  const src = publicImageUrl(category.imagePath);

  const edit = () =>
    setDraft({ id: category.id, name: category.name, slug: category.slug, description: category.description ?? "", parentId: category.parentId ?? "", displayOrder: category.displayOrder, isActive: category.isActive, imagePath: category.imagePath });
  // A new subcategory starts with this category as its parent.
  const addSubcategory = () => setDraft({ ...blankCategory, parentId: category.id });

  return (
    <div className="mb-4 flex items-start gap-4">
      <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground">
        {src ? <Image src={src} alt="" fill sizes="64px" className="object-cover" /> : <FolderTree className="size-6" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <PageHeader
          className="mb-0"
          title={category.name}
          description={
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-xs">/{category.slug}</span>
              <StatusBadge tone={category.isActive ? "active" : "draft"}>{category.isActive ? "Active" : "Inactive"}</StatusBadge>
              {category.description ? <span className="basis-full">{category.description}</span> : null}
            </span>
          }
          actions={
            canManage || canDelete ? (
              <>
                {canManage ? (
                  <>
                    <Button variant="outline" onClick={edit}>
                      <Pencil aria-hidden /> Edit category
                    </Button>
                    <Button variant="outline" onClick={addSubcategory}>
                      <FolderPlus aria-hidden /> Add subcategory
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
                    <Trash2 aria-hidden /> Delete category
                  </Button>
                ) : null}
              </>
            ) : null
          }
        />
      </div>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent finalFocus={finalFocus} className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit category" : "New subcategory"}</DialogTitle>
            <DialogDescription>{draft?.id ? "Change the category. Its subcategories and products stay with it." : `A new category inside ${category.name}. You can change where it sits below.`}</DialogDescription>
          </DialogHeader>
          {draft ? (
            <CategoryForm
              key={draft.id ?? `new:${draft.parentId}`}
              initial={draft}
              rows={rows}
              onSaved={() => {
                setDraft(null);
                router.refresh();
              }}
              onCancel={() => setDraft(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      {deleting ? (
        <DeleteCategoryDialog
          category={{ id: category.id, name: category.name }}
          rows={rows}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            // The page no longer exists: go to the category it sat in, or to the list.
            setDeleting(false);
            router.replace(category.parentId ? `${ROUTES.categories}/${category.parentId}` : ROUTES.categories);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

"use client";

import { Fragment, useCallback, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronsDownUp, ChevronsUpDown, FolderTree, FolderX, Plus, SearchX } from "lucide-react";
import { toast } from "sonner";
import { setCategoryActiveAction } from "@/app/(dashboard)/dashboard/categories/actions";
import { blankCategory, CategoryForm, type CategoryChoice, type CategoryDraft } from "@/components/categories/category-form";
import { CategoryTree } from "@/components/categories/category-tree";
import type { FormState } from "@/components/shared/embedded-form";
import { DeleteCategoryDialog } from "@/components/categories/delete-category-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFilters } from "@/components/shared/list-filters";
import { PageHeader } from "@/components/shared/page-header";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROUTES } from "@/config/app";
import { allBranchIds, countNodes, defaultExpanded, visibleRows, type CategoryTreeNode } from "@/lib/categories/tree";
import { useReturnFocus } from "@/lib/hooks/use-return-focus";

type Props = {
  /** The categories to show: the whole tree, the focused branch, or the search result (matches with the path to them). */
  nodes: CategoryTreeNode[];
  /** Every category, flat, for the parent choice of the form. Empty for members who cannot edit. */
  rows: CategoryChoice[];
  q: string;
  /** The category whose branch is shown, with the path to it (top level first). */
  focus: string | null;
  breadcrumb: { id: string; name: string }[];
  focusMissing: boolean;
  /** For a search: how many categories match, and which branches to open so every match is visible. */
  matchCount: number | null;
  searchExpand: string[];
  canManage: boolean;
  canDelete: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The Categories page: the category tree (any depth), search, a focus on one branch, and add / edit / activate / delete.
 * It shows what the server sent; every change goes through a server action and then `router.refresh()` loads the new tree.
 * Which branches are open is kept here, so it survives a refresh. The parent of the page gives this component a `key`
 * that changes with the search and the focus, which starts the open branches afresh.
 */
export function CategoryManager({ nodes, rows, q, focus, breadcrumb, focusMissing, matchCount, searchExpand, canManage, canDelete }: Props) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<Set<string>>(() => (q ? new Set(searchExpand) : defaultExpanded(nodes)));
  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  // The form reports whether it is saving, so the dialog is not closed over a save that is running.
  const saving = useRef(false);
  const onFormState = useCallback((state: FormState) => {
    saving.current = state.pending;
  }, []);
  const [toDelete, setToDelete] = useState<CategoryTreeNode | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const finalFocus = useReturnFocus(draft !== null);

  const visible = useMemo(() => visibleRows(nodes, expanded), [nodes, expanded]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const open = (node?: CategoryTreeNode, parentId = "") => {
    setDraft(
      node
        ? { id: node.id, name: node.name, slug: node.slug, description: node.description ?? "", parentId: node.parentId ?? "", displayOrder: node.displayOrder, isActive: node.isActive, imagePath: node.imagePath }
        : { ...blankCategory, parentId },
    );
  };

  const toggleActive = (node: CategoryTreeNode) => {
    setBusyId(node.id);
    startTransition(async () => {
      const res = await setCategoryActiveAction(node.id, !node.isActive);
      setBusyId(null);
      if (res.ok) {
        toast.success(node.isActive ? `"${node.name}" is now inactive` : `"${node.name}" is now active`);
        router.refresh();
      } else toast.error(res.error);
    });
  };

  const add = canManage ? (
    <Button onClick={() => open()}>
      <Plus aria-hidden /> Add category
    </Button>
  ) : null;

  const hasBranches = visible.some((r) => r.node.children.length > 0);
  const expandControls = hasBranches ? (
    <>
      <Button variant="outline" onClick={() => setExpanded(allBranchIds(nodes))}>
        <ChevronsUpDown aria-hidden /> Expand all
      </Button>
      <Button variant="outline" onClick={() => setExpanded(new Set())}>
        <ChevronsDownUp aria-hidden /> Collapse all
      </Button>
    </>
  ) : null;

  const empty = nodes.length === 0;
  let body: React.ReactNode;
  if (focusMissing) {
    body = (
      <EmptyState
        icon={FolderX}
        title="That category no longer exists"
        description="It may have been deleted. Go back to see all your categories."
        action={
          <Link href={ROUTES.categories} className={buttonVariants({ variant: "outline" })}>
            All categories
          </Link>
        }
      />
    );
  } else if (empty && q) {
    body = (
      <EmptyState
        icon={SearchX}
        title={`No categories match "${q}"`}
        description="Check the spelling, or search for part of the name or handle."
        action={
          <Link href={focus ? `${ROUTES.categories}?focus=${focus}` : ROUTES.categories} className={buttonVariants({ variant: "outline" })}>
            Clear search
          </Link>
        }
      />
    );
  } else if (empty) {
    body = <EmptyState icon={FolderTree} title="No categories yet" description="Categories organise products into a tree, like Electronics, with Mobiles inside it and Android inside that. Nest them as deep as you need." action={add} />;
  } else {
    body = (
      <>
        <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
          {q && matchCount !== null ? `${plural(matchCount, "category matches", "categories match")} "${q}"` : plural(countNodes(nodes), "category", "categories")}
        </p>
        <CategoryTree
          rows={visible}
          expanded={expanded}
          canManage={canManage}
          canDelete={canDelete}
          busyId={busyId}
          onToggle={toggle}
          onAddChild={(node) => open(undefined, node.id)}
          onEdit={(node) => open(node)}
          onDelete={setToDelete}
          onToggleActive={toggleActive}
        />
      </>
    );
  }

  return (
    <>
      {/* With nothing to show the empty state carries the Add button, so it is never shown twice. */}
      <PageHeader
        title="Categories"
        description="Organise your catalog into a browsable tree of categories and subcategories."
        actions={
          empty ? null : (
            <>
              {expandControls}
              {add}
            </>
          )
        }
      />
      {focus && !focusMissing ? (
        <Breadcrumb className="mb-3">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={ROUTES.categories} />}>All categories</BreadcrumbLink>
            </BreadcrumbItem>
            {breadcrumb.map((c, i) => (
              <Fragment key={c.id}>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  {i === breadcrumb.length - 1 ? <BreadcrumbPage>{c.name}</BreadcrumbPage> : <BreadcrumbLink render={<Link href={`${ROUTES.categories}?focus=${c.id}`} />}>{c.name}</BreadcrumbLink>}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      ) : null}
      {!focusMissing && (nodes.length > 0 || q) ? <ListFilters searchPlaceholder="Search categories" /> : null}
      {body}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && !saving.current && setDraft(null)}>
        <DialogContent finalFocus={finalFocus} className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit category" : draft?.parentId ? "New subcategory" : "New category"}</DialogTitle>
            <DialogDescription>Group products under a category. A category can sit inside another one, as deep as you need.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <CategoryForm
              key={draft.id ?? `new:${draft.parentId}`}
              initial={draft}
              rows={rows}
              onStateChange={onFormState}
              onSaved={() => {
                // Open the parent so the new (or moved) category is visible where it was saved.
                if (draft.parentId) setExpanded((prev) => new Set(prev).add(draft.parentId));
                setDraft(null);
                router.refresh();
              }}
              onCancel={() => setDraft(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {toDelete ? (
        <DeleteCategoryDialog
          key={toDelete.id}
          category={{ id: toDelete.id, name: toDelete.name }}
          rows={rows}
          onClose={() => setToDelete(null)}
          onDeleted={() => {
            setToDelete(null);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

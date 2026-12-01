import type { Metadata } from "next";
import { z } from "zod";
import { CategoryManager } from "@/components/categories/category-manager";
import { canDeleteCatalog, canManageCatalog } from "@/lib/auth/permissions";
import { countMatching, pruneToMatches, type CategoryTreeNode } from "@/lib/categories/tree";
import { AppError } from "@/lib/errors";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { getCategoryBreadcrumb, getCategoryTree, listCategories, searchCategoryIds } from "@/services/category.service";

export const metadata: Metadata = { title: "Categories" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The branch of `focus` with the path to it, or null when that category does not exist (any more). */
async function loadBranch(focus: string): Promise<{ tree: CategoryTreeNode[]; crumb: { id: string; name: string }[] } | null> {
  try {
    const [tree, crumb] = await Promise.all([getCategoryTree(focus), getCategoryBreadcrumb(focus)]);
    return { tree, crumb };
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

/**
 * URL-driven, like the other lists: `?q=` searches, `?focus=<id>` shows one branch. The tree comes from the API already nested
 * and ordered; a search keeps the matches and the path to them. Nothing is filtered in the browser.
 */
export default async function CategoriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const q = (first(raw.q) ?? "").trim().slice(0, 80);
  const parsedFocus = z.uuid().safeParse(first(raw.focus));
  const focus = parsedFocus.success ? parsedFocus.data : null;

  const { active } = await requireWorkspaceCan("catalog:view");
  const canManage = canManageCatalog(active);
  const canDelete = canDeleteCatalog(active);
  const [loaded, allCategories, matchIds] = await Promise.all([
    focus ? loadBranch(focus) : getCategoryTree().then((tree) => ({ tree, crumb: [] })),
    // Only members who can edit or delete need the flat list (the form's parent choice, and where the contents of a deleted category go).
    canManage || canDelete ? listCategories() : Promise.resolve([]),
    q ? searchCategoryIds(q) : Promise.resolve(null),
  ]);

  let nodes = loaded?.tree ?? [];
  let searchExpand: string[] = [];
  let matchCount: number | null = null;
  if (matchIds) {
    const matches = new Set(matchIds);
    const pruned = pruneToMatches(nodes, matches);
    nodes = pruned.nodes;
    searchExpand = [...pruned.expand];
    matchCount = countMatching(nodes, matches);
  }

  return (
    <CategoryManager
      // A new search or focus starts with fresh open branches; a refresh after a save keeps them.
      key={`${q}|${focus ?? ""}`}
      nodes={nodes}
      rows={allCategories.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, isActive: c.isActive, displayOrder: c.displayOrder }))}
      q={q}
      focus={focus}
      breadcrumb={loaded?.crumb ?? []}
      focusMissing={focus !== null && loaded === null}
      matchCount={matchCount}
      searchExpand={searchExpand}
      canManage={canManage}
      canDelete={canDelete}
    />
  );
}

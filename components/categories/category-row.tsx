"use client";

import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Package,
  Pencil,
  Power,
  Trash2,
} from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/config/app";
import type { CategoryTreeNode, VisibleRow } from "@/lib/categories/tree";
import { cn } from "@/lib/utils";

/** One level moves a row in by this much; past MAX_INDENT_LEVELS the row stays put and shows its level instead, so a deep tree never runs off the screen. */
const INDENT_PX = 16;
const MAX_INDENT_LEVELS = 10;

/** The columns of a row from `md` up. The same template is used by the header in `CategoryTree`. */
export const ROW_COLUMNS =
  "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_6rem_8rem_4rem_2rem]";

const productsLabel = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

export type CategoryRowActions = {
  onToggle: (id: string) => void;
  onAddChild: (node: CategoryTreeNode) => void;
  onEdit: (node: CategoryTreeNode) => void;
  onDelete: (node: CategoryTreeNode) => void;
  onToggleActive: (node: CategoryTreeNode) => void;
};

type Props = CategoryRowActions & {
  row: VisibleRow;
  expanded: boolean;
  /** The one row of the tree that is reachable with Tab (the others are reached with the arrow keys). */
  tabbable: boolean;
  canManage: boolean;
  canDelete: boolean;
  /** An action on this category is running. */
  busy: boolean;
  rowRef: (el: HTMLDivElement | null) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onFocus: () => void;
};

/** A line of the category tree: expand toggle, name, handle, product count, status, display order and the actions menu. */
export function CategoryRow({
  row,
  expanded,
  tabbable,
  canManage,
  canDelete,
  busy,
  rowRef,
  onKeyDown,
  onFocus,
  onToggle,
  onAddChild,
  onEdit,
  onDelete,
  onToggleActive,
}: Props) {
  const { node, level } = row;
  // Only children that are part of the tree being shown count (a search result keeps just the path to its matches).
  const hasChildren = node.children.length > 0;
  const indent = (Math.min(level, MAX_INDENT_LEVELS) - 1) * INDENT_PX;
  const status = !node.isActive
    ? { tone: "draft" as const, label: "Inactive" }
    : row.hiddenByParent
      ? { tone: "neutral" as const, label: "Hidden by parent" }
      : { tone: "active" as const, label: "Active" };

  return (
    <div
      ref={rowRef}
      role="treeitem"
      aria-selected={false}
      aria-level={level}
      aria-posinset={row.posInSet}
      aria-setsize={row.setSize}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-busy={busy || undefined}
      tabIndex={tabbable ? 0 : -1}
      onKeyDown={onKeyDown}
      onFocus={(e) => {
        if (e.target === e.currentTarget) onFocus();
      }}
      data-level={level}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b px-3 py-2 outline-none last:border-b-0 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
        ROW_COLUMNS,
        busy && "opacity-60",
      )}
    >
      <div
        className="flex min-w-0 items-center gap-1"
        style={{ paddingLeft: indent }}
      >
        {hasChildren ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onToggle(node.id)}
            aria-label={`${expanded ? "Collapse" : "Expand"} ${node.name}`}
            className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {expanded ? (
              <ChevronDown className="size-4" aria-hidden />
            ) : (
              <ChevronRight className="size-4" aria-hidden />
            )}
          </button>
        ) : (
          <span className="size-6 shrink-0" aria-hidden />
        )}
        <div className="min-w-0">
          {/* The name opens the category's page. Tab keeps to one stop per tree, so the link is reached with the mouse; "View products" in the row menu is the keyboard way. */}
          <Link
            href={`${ROUTES.categories}/${node.id}`}
            tabIndex={-1}
            className={cn(
              "block truncate font-medium hover:underline",
              !node.isActive && "text-muted-foreground",
            )}
          >
            {node.name}
            {level > MAX_INDENT_LEVELS ? (
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                level {level}
              </span>
            ) : null}
          </Link>
          {node.description ? (
            <span className="block max-w-sm truncate text-xs text-muted-foreground">
              {node.description}
            </span>
          ) : null}
          <span className="block text-xs text-muted-foreground md:hidden">
            {productsLabel(node.productCount)} · {status.label}
          </span>
        </div>
      </div>
      <span className="hidden truncate font-mono text-xs text-muted-foreground md:block">
        {node.slug}
      </span>
      <span className="hidden text-right text-sm tabular-nums md:block">
        {productsLabel(node.productCount)}
      </span>
      <span className="hidden md:block">
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </span>
      <span
        className="hidden text-right text-sm text-muted-foreground tabular-nums md:block"
        title="Display order"
      >
        {node.displayOrder}
      </span>
      <div className="flex justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
            )}
            aria-label={`Actions for ${node.name}`}
          >
            <MoreHorizontal aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuItem
              render={<Link href={`${ROUTES.categories}/${node.id}`} />}
            >
              <Package aria-hidden /> View products
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<Link href={`${ROUTES.categories}?focus=${node.id}`} />}
            >
              <FolderOpen aria-hidden /> Show only this branch
            </DropdownMenuItem>
            {canManage ? (
              <>
                <DropdownMenuItem onClick={() => onAddChild(node)}>
                  <FolderPlus aria-hidden /> Add subcategory
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onEdit(node)}>
                  <Pencil aria-hidden /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onToggleActive(node)}>
                  <Power aria-hidden />{" "}
                  {node.isActive ? "Deactivate" : "Activate"}
                </DropdownMenuItem>
              </>
            ) : null}
            {canDelete ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onDelete(node)}
                >
                  <Trash2 aria-hidden /> Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

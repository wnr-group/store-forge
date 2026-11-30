"use client";

import { useRef, useState } from "react";
import { CategoryRow, ROW_COLUMNS, type CategoryRowActions } from "@/components/categories/category-row";
import type { VisibleRow } from "@/lib/categories/tree";
import { cn } from "@/lib/utils";

type Props = CategoryRowActions & {
  /** The rows to show, already limited to the expanded branches (see `visibleRows`). */
  rows: VisibleRow[];
  expanded: ReadonlySet<string>;
  canManage: boolean;
  canDelete: boolean;
  /** The category an action is running on, if any. */
  busyId: string | null;
};

/**
 * The category tree as an accessible tree: one `treeitem` per visible category with its level, position and expanded state.
 * Only one row is in the Tab order; the arrow keys move between rows (Up/Down), open and close a branch (Right/Left) and jump to
 * the first and last row (Home/End). The depth is not limited.
 */
export function CategoryTree({ rows, expanded, canManage, canDelete, busyId, ...actions }: Props) {
  const refs = useRef(new Map<string, HTMLDivElement>());
  const [activeId, setActiveId] = useState<string | null>(null);
  // The row that is in the Tab order: the one last focused, or the first row when that one is no longer visible.
  const tabbableId = rows.some((r) => r.node.id === activeId) ? activeId : (rows[0]?.node.id ?? null);

  const focusRow = (index: number) => {
    const target = rows[Math.max(0, Math.min(rows.length - 1, index))];
    if (!target) return;
    setActiveId(target.node.id);
    refs.current.get(target.node.id)?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, index: number) => {
    // Keys pressed inside the row's own controls (the actions menu) are theirs.
    if (e.target !== e.currentTarget) return;
    const { node, level } = rows[index];
    const hasChildren = node.children.length > 0;
    const isOpen = expanded.has(node.id);
    switch (e.key) {
      case "ArrowDown":
        focusRow(index + 1);
        break;
      case "ArrowUp":
        focusRow(index - 1);
        break;
      case "Home":
        focusRow(0);
        break;
      case "End":
        focusRow(rows.length - 1);
        break;
      case "ArrowRight":
        if (hasChildren && !isOpen) actions.onToggle(node.id);
        else if (hasChildren) focusRow(index + 1);
        break;
      case "ArrowLeft":
        if (hasChildren && isOpen) actions.onToggle(node.id);
        else {
          // Back to the parent: the nearest earlier row that is one level up.
          for (let i = index - 1; i >= 0; i--) {
            if (rows[i].level < level) {
              focusRow(i);
              break;
            }
          }
        }
        break;
      case "Enter":
      case " ":
        if (hasChildren) actions.onToggle(node.id);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div aria-hidden className={cn("hidden grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground md:grid", ROW_COLUMNS)}>
        <span>Name</span>
        <span>Handle</span>
        <span className="text-right">Products</span>
        <span>Status</span>
        <span className="text-right">Order</span>
        <span />
      </div>
      <div role="tree" aria-label="Categories">
        {rows.map((row, index) => (
          <CategoryRow
            key={row.node.id}
            row={row}
            expanded={expanded.has(row.node.id)}
            tabbable={row.node.id === tabbableId}
            canManage={canManage}
            canDelete={canDelete}
            busy={busyId === row.node.id}
            rowRef={(el) => {
              if (el) refs.current.set(row.node.id, el);
              else refs.current.delete(row.node.id);
            }}
            onKeyDown={(e) => onKeyDown(e, index)}
            onFocus={() => setActiveId(row.node.id)}
            {...actions}
          />
        ))}
      </div>
    </div>
  );
}

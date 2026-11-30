"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ancestorIds, buildPickerTree, PATH_SEPARATOR, pathLabel, pickerRows, searchPicker, type PickerCategory } from "@/lib/categories/picker";

export const NONE_VALUE = "__none__";
const INDENT_PX = 16;
const MAX_INDENT_LEVELS = 8;

type Props = {
  /** Every category, flat. */
  rows: PickerCategory[];
  /** Categories that cannot be chosen. They are not shown. */
  excluded?: ReadonlySet<string>;
  isSelected: (id: string) => boolean;
  /** A category was chosen (Enter or click). The parent decides what that means: pick one and close, or tick and stay open. */
  onPick: (id: string) => void;
  /** A first line that chooses nothing, for a single choice ("None (top level)"). */
  noneOption?: { label: string; selected: boolean; onPick: () => void };
  /** Categories to make visible when the panel opens (the ones already chosen): the paths to them are expanded. */
  reveal?: string[];
  /** The row to highlight first. */
  initialHighlight?: string;
  searchLabel?: string;
};

/**
 * The list inside a category selector: a search box, and either the tree to browse (chevrons, or Right/Left arrows) or, once
 * something is typed, a flat list of matches with their complete paths. It only draws the list; what choosing a row means
 * (single choice or ticking several) is up to the component that owns it. Mount it when the popover opens: it starts afresh.
 */
export function CategoryPickerPanel({ rows, excluded, isSelected, onPick, noneOption, reveal = [], initialHighlight, searchLabel = "Search categories" }: Props) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(reveal.flatMap((id) => ancestorIds(rows, id))));
  const [highlight, setHighlight] = useState(initialHighlight ?? (noneOption ? NONE_VALUE : ""));

  const tree = useMemo(() => buildPickerTree(rows, excluded), [rows, excluded]);
  const browse = useMemo(() => pickerRows(tree, expanded), [tree, expanded]);
  const searching = query.trim().length > 0;
  const matches = useMemo(() => (searching ? searchPicker(rows, query, excluded) : []), [rows, query, excluded, searching]);

  const toggle = (categoryId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });

  // Browsing only (the search box is empty, so the arrow keys have nothing else to do): Right opens a branch, Left closes it or goes to the parent.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (searching) return;
    const index = browse.findIndex((r) => r.node.id === highlight);
    if (index < 0) return;
    const row = browse[index];
    if (e.key === "ArrowRight" && row.hasChildren && !row.expanded) {
      toggle(row.node.id);
      e.preventDefault();
    } else if (e.key === "ArrowLeft") {
      if (row.hasChildren && row.expanded) {
        toggle(row.node.id);
        e.preventDefault();
      } else {
        for (let i = index - 1; i >= 0; i--) {
          if (browse[i].level < row.level) {
            setHighlight(browse[i].node.id);
            e.preventDefault();
            break;
          }
        }
      }
    }
  };

  return (
    <Command shouldFilter={false} value={highlight} onValueChange={setHighlight} onKeyDown={onKeyDown}>
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search categories…" aria-label={searchLabel} />
      <CommandList aria-label="Categories">
        {searching ? (
          <>
            {matches.length === 0 ? <CommandEmpty>No category matches “{query.trim()}”.</CommandEmpty> : null}
            {matches.map((m) => (
              <CommandItem key={m.id} value={m.id} data-checked={isSelected(m.id)} onSelect={() => onPick(m.id)} aria-label={m.label}>
                <span className="min-w-0 truncate">
                  {m.context ? (
                    <span className="text-muted-foreground">
                      {m.context}
                      {PATH_SEPARATOR}
                    </span>
                  ) : null}
                  {m.name}
                </span>
                {!m.isActive ? <span className="shrink-0 text-xs text-muted-foreground">Inactive</span> : null}
              </CommandItem>
            ))}
          </>
        ) : (
          <>
            {noneOption ? (
              <CommandItem value={NONE_VALUE} data-checked={noneOption.selected} onSelect={noneOption.onPick}>
                {noneOption.label}
              </CommandItem>
            ) : null}
            {browse.map(({ node, level, hasChildren, expanded: isOpen }) => (
              <CommandItem
                key={node.id}
                value={node.id}
                data-checked={isSelected(node.id)}
                onSelect={() => onPick(node.id)}
                style={{ paddingLeft: 8 + (Math.min(level, MAX_INDENT_LEVELS) - 1) * INDENT_PX }}
                aria-label={pathLabel(rows, node.id)}
              >
                {hasChildren ? (
                  <span
                    role="button"
                    aria-label={`${isOpen ? "Collapse" : "Expand"} ${node.name}`}
                    aria-expanded={isOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(node.id);
                    }}
                    onPointerDown={(e) => e.preventDefault()}
                    className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    {isOpen ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                  </span>
                ) : (
                  <span className="size-5 shrink-0" aria-hidden />
                )}
                <span className="min-w-0 truncate">{node.name}</span>
                {!node.isActive ? <span className="shrink-0 text-xs text-muted-foreground">Inactive</span> : null}
              </CommandItem>
            ))}
            {browse.length === 0 ? <p className="px-2 py-3 text-sm text-muted-foreground">There are no categories yet.</p> : null}
          </>
        )}
      </CommandList>
    </Command>
  );
}

"use client";

import { useState } from "react";
import { ChevronsUpDown, Star, X } from "lucide-react";
import { CategoryPickerPanel } from "@/components/categories/category-picker-panel";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { pathLabel, type PickerCategory } from "@/lib/categories/picker";
import { makeMain, MAX_SELECTED, orderedIds, removeCategory, toggleCategory, type Selection } from "@/lib/categories/selection";
import { cn } from "@/lib/utils";

type Props = {
  id: string;
  /** Every category, flat. */
  rows: PickerCategory[];
  value: Selection;
  onChange: (next: Selection) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/**
 * Choose several categories from a tree of any depth, for one product. The list opens like the parent selector (browse level
 * by level, or search by path) but stays open while categories are ticked. The chosen ones are listed below as chips, each with
 * its complete path, a way to remove it, and a way to make it the main category (the first one chosen starts as main).
 */
export function CategoryMultiSelect({ id, rows, value, onChange, disabled, invalid, describedBy }: Props) {
  const [open, setOpen] = useState(false);
  const chosen = orderedIds(value);
  const full = chosen.length >= MAX_SELECTED;

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          className="flex h-[var(--control-h,2.25rem)] w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30"
        >
          <span className="truncate text-muted-foreground">{chosen.length === 0 ? "Select categories…" : `${chosen.length} selected. Add or remove…`}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--anchor-width) min-w-64 gap-0 p-0">
          <CategoryPickerPanel
            rows={rows}
            isSelected={(categoryId) => value.ids.includes(categoryId)}
            // Ticking a category toggles it; the list stays open so several can be ticked. At the limit only removing is possible.
            onPick={(categoryId) => (full && !value.ids.includes(categoryId) ? undefined : onChange(toggleCategory(value, categoryId)))}
            reveal={chosen}
            initialHighlight={chosen[0]}
            searchLabel="Search categories to add"
          />
        </PopoverContent>
      </Popover>

      {chosen.length === 0 ? (
        <p className="text-xs text-muted-foreground">Uncategorised. Pick one or more categories, at any level.</p>
      ) : (
        <ul aria-label="Selected categories" className="space-y-1.5">
          {chosen.map((categoryId) => {
            const label = pathLabel(rows, categoryId) || "Unknown category";
            const row = rows.find((r) => r.id === categoryId);
            const isMain = value.primaryId === categoryId;
            return (
              <li key={categoryId} className={cn("flex items-center gap-1.5 rounded-lg border bg-muted/30 py-1 pr-1 pl-2.5 text-sm", isMain && "border-primary/40 bg-primary/5")}>
                <span className="min-w-0 flex-1 truncate" title={label}>
                  {label}
                  {row && row.isActive === false ? <span className="ml-2 text-xs text-muted-foreground">Inactive</span> : null}
                </span>
                {isMain ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-background px-1.5 py-0.5 text-[11px] font-medium">
                    <Star className="size-3 fill-current" aria-hidden /> Main
                  </span>
                ) : (
                  <Button type="button" variant="ghost" size="xs" onClick={() => onChange(makeMain(value, categoryId))} disabled={disabled} aria-label={`Make ${label} the main category`}>
                    Make main
                  </Button>
                )}
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => onChange(removeCategory(value, categoryId))} disabled={disabled} aria-label={`Remove ${label}`}>
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {full ? <p className="text-xs text-muted-foreground">You can choose up to {MAX_SELECTED} categories.</p> : null}
    </div>
  );
}

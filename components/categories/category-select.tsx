"use client";

import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { CategoryPickerPanel, NONE_VALUE } from "@/components/categories/category-picker-panel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { pathLabel, type PickerCategory } from "@/lib/categories/picker";
import { cn } from "@/lib/utils";

type Props = {
  id: string;
  /** Every category, flat. */
  rows: PickerCategory[];
  /** The chosen category id, or "" for none. */
  value: string;
  onChange: (id: string) => void;
  /** Categories that cannot be chosen (for a parent: the category itself and everything inside it). They are not shown. */
  excluded?: ReadonlySet<string>;
  noneLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/**
 * Choose one category from a tree of any depth. Open it to browse level by level (chevrons, or Right/Left arrows), or type to
 * search: a search lists the matching categories with their complete path. Whatever is chosen is shown by its complete path.
 */
export function CategorySelect({ id, rows, value, onChange, excluded, noneLabel = "None (top level)", disabled, invalid, describedBy }: Props) {
  const [open, setOpen] = useState(false);
  const selectedLabel = value ? pathLabel(rows, value) || "Unknown category" : "";

  const choose = (categoryId: string) => {
    onChange(categoryId);
    setOpen(false);
  };

  return (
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
        <span className={cn("truncate", !value && "text-muted-foreground")}>{value ? selectedLabel : noneLabel}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 gap-0 p-0">
        {/* Mounted only while open, so every opening starts on the chosen category with the path to it open. */}
        <CategoryPickerPanel
          rows={rows}
          excluded={excluded}
          isSelected={(categoryId) => value === categoryId}
          onPick={choose}
          noneOption={{ label: noneLabel, selected: value === "", onPick: () => choose("") }}
          reveal={value ? [value] : []}
          initialHighlight={value || NONE_VALUE}
        />
      </PopoverContent>
    </Popover>
  );
}

"use client";

import { Minus, Plus } from "lucide-react";
import { MAX_LINE_QUANTITY } from "@/lib/cart/cart";
import { cn } from "@/lib/utils";

/** The small square quantity control of the bag: a hairline box with minus, the number and plus. */
export function QtyStepper({ value, onChange, label, className, pill = false }: { value: number; onChange: (next: number) => void; label: string; className?: string; /** A larger rounded control, for the bag page. */ pill?: boolean }) {
  const btn = cn("flex h-full items-center justify-center text-[color:var(--sf-color-muted)] transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-[color:var(--sf-color-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary", pill ? "w-10" : "w-7");
  return (
    <div role="group" aria-label={`Quantity of ${label}`} className={cn("inline-flex items-stretch border border-border bg-transparent text-[15px] text-foreground", pill ? "h-11 w-32 rounded-full" : "h-8 w-20 rounded-[var(--pg-radius,0px)]", className)}>
      <button type="button" aria-label={`Decrease quantity of ${label}`} disabled={value <= 1} onClick={() => onChange(value - 1)} className={btn}>
        <Minus className={pill ? "size-3.5" : "size-3"} strokeWidth={1.5} aria-hidden />
      </button>
      <span className="flex flex-1 items-center justify-center tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label={`Increase quantity of ${label}`} disabled={value >= MAX_LINE_QUANTITY} onClick={() => onChange(value + 1)} className={btn}>
        <Plus className={pill ? "size-3.5" : "size-3"} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

/**
 * The filters of a category's product list that the shared search bar does not have: SKU, a price range, and whether to include the
 * products of subcategories. Like the rest of the list they live in the URL (every change rewrites it and goes back to page 1), and
 * the server does the filtering.
 */
export function CategoryProductFilters({ currency }: { currency: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [sku, setSku] = useState(params.get("sku") ?? "");
  const [min, setMin] = useState(params.get("min") ?? "");
  const [max, setMax] = useState(params.get("max") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const push = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v.trim() === "") next.delete(k);
      else next.set(k, v.trim());
    }
    next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  // Typing waits a moment so the page is not reloaded on every key.
  const later = (key: string, value: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => push({ [key]: value }), 400);
  };

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
      <Input
        value={sku}
        onChange={(e) => {
          setSku(e.target.value);
          later("sku", e.target.value);
        }}
        placeholder="SKU"
        aria-label="Search by SKU"
        className="w-32"
        maxLength={64}
      />
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Input
          value={min}
          onChange={(e) => {
            setMin(e.target.value);
            later("min", e.target.value);
          }}
          inputMode="decimal"
          placeholder="Min price"
          aria-label={`Lowest price (${currency})`}
          className="w-28"
        />
        <span aria-hidden>to</span>
        <Input
          value={max}
          onChange={(e) => {
            setMax(e.target.value);
            later("max", e.target.value);
          }}
          inputMode="decimal"
          placeholder="Max price"
          aria-label={`Highest price (${currency})`}
          className="w-28"
        />
        <span className="text-xs">{currency}</span>
      </div>
      <label className="flex items-center gap-2 text-sm sm:ml-auto">
        <Switch checked={params.get("sub") === "1"} onCheckedChange={(on) => push({ sub: on ? "1" : null })} aria-label="Include products from subcategories" />
        Include products from subcategories
      </label>
    </div>
  );
}

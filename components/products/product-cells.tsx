"use client";

import { useState } from "react";
import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { publicImageUrl } from "@/lib/storage/paths";

/** The product picture of a list row. */
export function Thumb({ path, name }: { path: string | null; name: string }) {
  const src = publicImageUrl(path);
  // A failed load (storage hiccup, deleted file) falls back to the placeholder instead of a broken-image glyph.
  const [failed, setFailed] = useState(false);
  return (
    <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground">
      {src && !failed ? <Image src={src} alt={name} fill sizes="40px" className="object-cover" onError={() => setFailed(true)} /> : <ImageIcon className="size-4" aria-hidden />}
    </span>
  );
}

/** What a list row says about stock: not tracked, out, low, or the amount in stock. */
export function StockCell({ row }: { row: { trackInventory: boolean; hasVariants: boolean; variantCount: number; stock: number; lowStockThreshold: number } }) {
  if (!row.trackInventory) return <span className="text-muted-foreground">Not tracked</span>;
  const variants = row.hasVariants ? ` · ${row.variantCount} variant${row.variantCount === 1 ? "" : "s"}` : "";
  if (row.stock <= 0) return <StatusBadge tone="danger">Out of stock{variants}</StatusBadge>;
  if (row.stock <= row.lowStockThreshold) return <StatusBadge tone="warning">{`Low · ${row.stock}${variants}`}</StatusBadge>;
  return <span className="tabular-nums">{row.stock} in stock{variants}</span>;
}

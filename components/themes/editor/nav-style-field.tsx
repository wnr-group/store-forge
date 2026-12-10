"use client";

import { useId } from "react";
import type { SettingDescriptor } from "@/lib/templates/engine/descriptors";
import { NAV_STYLE_IDS, isNavStyleId, type NavStyleId } from "@/lib/templates/nav-style";
import { cn } from "@/lib/utils";

const BAR = "bg-foreground/70";
const SOFT = "bg-foreground/20";

/** A small drawing of each layout, so a merchant sees the choice before applying it. */
const WIREFRAMES: Record<NavStyleId, { title: string; note: string; draw: () => React.ReactNode }> = {
  theme: {
    title: "Theme's own",
    note: "The header this theme comes with",
    draw: () => (
      <div className="flex h-full items-center gap-1.5 px-2">
        <span className={cn("h-2 w-6 rounded-sm", BAR)} />
        <span className="mx-auto flex gap-1"><i className={cn("h-1 w-4 rounded-full", SOFT)} /><i className={cn("h-1 w-4 rounded-full", SOFT)} /><i className={cn("h-1 w-4 rounded-full", SOFT)} /></span>
        <span className={cn("size-2 rounded-full", SOFT)} />
      </div>
    ),
  },
  pill: {
    title: "Pill menu",
    note: "Links in a rounded pill and a button",
    draw: () => (
      <div className="flex h-full items-center gap-1.5 px-2">
        <span className={cn("h-2 w-6 rounded-sm", BAR)} />
        <span className="ml-1 flex items-center gap-1 rounded-full border border-foreground/25 bg-foreground/5 p-0.5">
          <i className="h-2 w-5 rounded-full border border-foreground/25 bg-background" />
          <i className={cn("h-1 w-4 rounded-full", SOFT)} />
          <i className={cn("mr-0.5 h-1 w-4 rounded-full", SOFT)} />
        </span>
        <span className="ml-auto flex h-3.5 items-center gap-1 rounded-full bg-foreground/80 pl-2 pr-0.5">
          <i className="h-1 w-3 rounded-full bg-background/70" />
          <i className="size-2.5 rounded-full bg-background" />
        </span>
      </div>
    ),
  },
  scroll: {
    title: "Editorial, shrinks",
    note: "Centred logo over ruled links, folds on scroll",
    draw: () => (
      <div className="flex h-full flex-col justify-between py-1">
        <div className="flex flex-col items-center gap-1 px-2 pt-0.5">
          <span className={cn("h-2 w-7 rounded-sm", BAR)} />
          <span className="flex w-full justify-center gap-2 border-t border-foreground/20 pt-1"><i className={cn("h-0.5 w-4 rounded-full", SOFT)} /><i className={cn("h-0.5 w-4 rounded-full", SOFT)} /><i className={cn("h-0.5 w-4 rounded-full", SOFT)} /></span>
        </div>
        <div className="flex items-center gap-1.5 border-t border-dashed border-foreground/25 bg-foreground/5 px-2 py-0.5">
          <span className={cn("h-1.5 w-4 rounded-sm", BAR)} />
          <span className="mx-auto flex gap-1.5"><i className={cn("h-0.5 w-3 rounded-full", SOFT)} /><i className={cn("h-0.5 w-3 rounded-full", SOFT)} /></span>
          <span className="h-1.5 w-4 bg-foreground/80" />
        </div>
      </div>
    ),
  },
  classic: {
    title: "Marketplace",
    note: "Wide search, cart button and a links strip",
    draw: () => (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 items-center gap-1.5 px-2">
          <span className={cn("h-2 w-5 rounded-sm", BAR)} />
          <span className="mx-1 flex h-3 flex-1 items-center rounded-full bg-foreground/10 px-1.5"><i className={cn("h-0.5 w-4 rounded-full", SOFT)} /></span>
          <span className="flex h-3 items-center gap-0.5 rounded-full bg-primary px-1.5"><i className="size-1 rounded-full bg-background" /><i className="size-1.5 rounded-full bg-background/80" /></span>
        </div>
        <div className="flex h-3.5 items-center gap-2 border-t border-foreground/15 bg-foreground/[0.07] px-2">
          <i className="h-0.5 w-4 rounded-full bg-foreground/60" /><i className={cn("h-0.5 w-4 rounded-full", SOFT)} /><i className={cn("h-0.5 w-4 rounded-full", SOFT)} />
          <i className="ml-auto h-0.5 w-4 rounded-full bg-primary" />
        </div>
      </div>
    ),
  },
};

/** The "Navbar style" setting as a grid of cards, each with a drawing of its layout. Picking one applies it to the preview at once. */
export function NavStyleField({ descriptor: d, value, onChange, disabled, error }: { descriptor: SettingDescriptor; value: unknown; onChange: (v: unknown) => void; disabled?: boolean; error?: string }) {
  const name = useId();
  const current: NavStyleId = isNavStyleId(value) ? value : isNavStyleId(d.default) ? d.default : "theme";
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="text-xs font-medium">{d.label}</legend>
      <div role="radiogroup" aria-label={d.label} className="grid grid-cols-2 gap-2">
        {NAV_STYLE_IDS.map((id) => {
          const w = WIREFRAMES[id];
          const on = current === id;
          return (
            <label key={id} className={cn("group flex cursor-pointer flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary", on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-foreground/40", disabled && "cursor-not-allowed opacity-60")}>
              <input type="radio" name={name} value={id} checked={on} onChange={() => onChange(id)} className="sr-only" />
              <span aria-hidden className="block h-12 overflow-hidden rounded-md border border-foreground/15 bg-background">{w.draw()}</span>
              <span className="px-0.5">
                <span className="block text-xs font-medium leading-tight">{w.title}</span>
                <span className="block text-[11px] leading-tight text-muted-foreground">{w.note}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </fieldset>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Search } from "lucide-react";
import { useUpgrade } from "@/components/billing/upgrade-provider";
import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { visibleNavItems, type NavKey } from "./nav-config";

/** Ctrl/Cmd+K quick navigation across the dashboard sections this member can open (the same list as the sidebar). */
export function CommandSearch({ navKey, hidden }: { navKey: NavKey; hidden?: string[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { locks, open: openUpgrade } = useUpgrade();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Autofill and some extensions dispatch keydown events without a `key`.
      if (e.key?.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    const lock = locks[href];
    // A locked section explains itself instead of opening a page the plan does not include.
    if (lock) openUpgrade(lock.feature, lock.access);
    else router.push(href);
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-8 w-8 justify-center px-0 text-muted-foreground sm:w-56 sm:justify-start sm:px-2.5"
        aria-label="Search"
      >
        <Search aria-hidden />
        <span className="hidden flex-1 text-left font-normal sm:inline">Search…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground sm:inline">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Jump to a section of your dashboard">
        <Command>
          <CommandInput placeholder="Go to…" />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup heading="Navigate">
              {visibleNavItems(navKey, hidden).map((item) => (
                <CommandItem key={item.href} value={item.label} onSelect={() => go(item.href)}>
                  <item.icon aria-hidden />
                  {item.label}
                  {locks[item.href] ? <Lock className="ml-auto size-3.5 text-muted-foreground" aria-label="Needs a paid plan" /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useStoreHref } from "@/components/storefront/store-link";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Search from anywhere: the header's search icon opens this panel over the current page (no route change). Enter goes to
 * the store's /search page with the term. Pressing "/" opens it too.
 */
export function SearchButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button type="button" aria-label="Search the store" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open ? <SearchPanel onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const href = useStoreHref();
  const input = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState("");

  useEffect(() => {
    input.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = term.trim();
    if (!q) return;
    onClose();
    router.push(href(`/search?q=${encodeURIComponent(q)}`));
  }

  return (
    <div data-sf-overlay="" className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Search the store">
      <button type="button" aria-label="Close search" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-in bg-foreground/40 backdrop-blur-[2px] duration-200 fade-in-0" />
      <div className="relative mx-3 mt-3 animate-in rounded-lg border border-border bg-background p-4 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)] duration-200 slide-in-from-top-4 fade-in-0 sm:mx-auto sm:mt-[88px] sm:max-w-xl sm:p-5">
        <form role="search" onSubmit={submit} className="flex h-12 items-center gap-3 rounded-md border border-border bg-white pl-4 pr-1.5 focus-within:border-foreground">
          <Search className="size-[18px] shrink-0 text-[color:var(--sf-color-muted)]" strokeWidth={1.5} aria-hidden />
          <input ref={input} value={term} onChange={(e) => setTerm(e.target.value)} type="search" name="q" placeholder="Search products" aria-label="Search this store" autoComplete="off" className="h-full min-w-0 flex-1 appearance-none bg-transparent p-0 text-[16px] leading-none outline-none placeholder:text-[color:var(--sf-color-muted)] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden" />
          <button type="button" onClick={onClose} aria-label="Close search" className="sf-hit flex size-9 shrink-0 items-center justify-center rounded-sm transition-colors hover:bg-muted">
            <X className="size-5" strokeWidth={1.5} aria-hidden />
          </button>
        </form>
        <p className="pt-3 text-[13px] text-[color:var(--sf-color-muted)]">Type what you are looking for and press Enter.</p>
      </div>
    </div>
  );
}

/**
 * The navbar search: an always-visible field with a search icon. Enter goes to the store's /search page with the term.
 * Used where the navbar has room; the icon button above covers small screens.
 */
export function SearchField({ className }: { className?: string }) {
  const router = useRouter();
  const href = useStoreHref();
  const [term, setTerm] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = term.trim();
    if (q) router.push(href(`/search?q=${encodeURIComponent(q)}`));
  }

  return (
    <div className={className}>
      <form role="search" onSubmit={submit} className="flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 transition-colors focus-within:border-foreground">
        <Search className="size-4 shrink-0 text-[color:var(--sf-color-muted)]" strokeWidth={1.5} aria-hidden />
        <input value={term} onChange={(e) => setTerm(e.target.value)} type="search" name="q" placeholder="Search products" aria-label="Search this store" autoComplete="off" className="h-full min-w-0 flex-1 appearance-none bg-transparent p-0 text-[14px] leading-none outline-none placeholder:text-[color:var(--sf-color-muted)] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden" />
      </form>
    </div>
  );
}

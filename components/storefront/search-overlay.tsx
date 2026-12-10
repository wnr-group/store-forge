"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { StoreLink, useStoreHref } from "@/components/storefront/store-link";
import { ArrowRight, Search, X } from "lucide-react";

/**
 * The navbar's search icon. A click opens a compact search card over the page, set in the theme's heading font on a
 * dimmed, softly blurred backdrop. Enter goes to the store's /search page with the term; Escape, the close button or a click on the backdrop
 * closes it. Pressing "/" opens it too. The overlay is drawn inside the theme's own wrapper (so it keeps the theme's colours and
 * fonts) but outside the header (so a header with a blur or a transform cannot trap it).
 */
export function SearchButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element | null>(null);

  const show = useCallback(() => {
    const el = trigger.current;
    setHost(el?.closest(".sf-theme") ?? el?.ownerDocument.body ?? null);
    setOpen(true);
  }, []);

  const hide = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show]);

  return (
    <>
      <button ref={trigger} type="button" aria-label="Search the store" aria-haspopup="dialog" aria-expanded={open} onClick={show} className={className}>
        {children}
      </button>
      {open && host ? createPortal(<SearchPanel onClose={hide} />, host) : null}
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
    const doc = input.current?.ownerDocument ?? document;
    const prev = doc.body.style.overflow;
    doc.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      doc.body.style.overflow = prev;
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

  const ready = term.trim().length > 0;

  return (
    <div data-sf-overlay="" className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh] sm:pt-[16vh]" role="dialog" aria-modal="true" aria-label="Search the store">
      <button type="button" aria-label="Close search" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-in cursor-default bg-foreground/30 backdrop-blur-sm duration-200 fade-in-0 motion-reduce:animate-none" />
      <div className="relative w-full max-w-xl animate-in overflow-hidden rounded-[10px] border border-foreground/10 bg-background shadow-[0_40px_90px_-30px_rgb(0_0_0/0.55)] duration-300 zoom-in-95 slide-in-from-top-3 fade-in-0 motion-reduce:animate-none">
        <form role="search" onSubmit={submit}>
          <div className="group relative flex items-center gap-3 px-5 py-4">
            <Search className="size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
            <input
              ref={input}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              type="search"
              name="q"
              placeholder="Search products"
              aria-label="Search this store"
              autoComplete="off"
              className="h-9 min-w-0 flex-1 appearance-none bg-transparent p-0 text-lg leading-none outline-none placeholder:text-foreground/35 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
              style={{ fontFamily: "var(--sf-font-heading, inherit)" }}
            />
            <button type="submit" disabled={!ready} aria-label="Search" className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-primary text-primary-foreground transition-all duration-200 enabled:hover:opacity-90 disabled:scale-75 disabled:opacity-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
            </button>
            <button type="button" onClick={onClose} aria-label="Close search" className="sf-hit grid size-9 shrink-0 place-items-center rounded-[6px] text-foreground/60 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <X className="size-[18px]" strokeWidth={1.75} aria-hidden />
            </button>
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-foreground/10" />
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-primary transition-transform duration-500 ease-out group-focus-within:scale-x-100 motion-reduce:transition-none" />
          </div>
        </form>
        <div className="flex items-center justify-between gap-4 bg-muted/50 px-5 py-3 text-xs text-foreground/55">
          <span>{ready ? <>Press <kbd className="rounded-[4px] border border-foreground/20 bg-background px-1.5 py-0.5 text-[10px]">Enter</kbd> to search</> : "Type a product, a category or a brand."}</span>
          <StoreLink href="/collections" onClick={onClose} className="shrink-0 underline-offset-4 transition-colors hover:text-foreground hover:underline">Browse collections</StoreLink>
        </div>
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

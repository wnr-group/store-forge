"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StoreLink as Link, useStoreHref } from "@/components/storefront/store-link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleUserRound, LogIn, LogOut, MapPin, Package, UserRound, UserPlus } from "lucide-react";
import { getProfileAction, logoutCustomerAction } from "@/app/s/[slug]/account/actions";
import { cn } from "@/lib/utils";

type Who = { fullName: string; email: string } | null;

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

const ITEM = "group flex items-center gap-3 rounded-[min(var(--radius-sm),10px)] px-3 py-2.5 text-[14px] text-foreground/85 transition-colors hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:outline-none";

/**
 * The account icon of a store header as a profile dropdown. Opening it asks who is signed in: a shopper sees their name, email and
 * quick links (orders, addresses, details, sign out); a visitor sees sign in and create account. Nothing is read until it is opened.
 */
export function AccountMenu({ storeSlug, className }: { storeSlug: string; className?: string }) {
  const router = useRouter();
  const href = useStoreHref();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ready">("idle");
  const [who, setWho] = useState<Who>(null);
  const root = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setState((s) => (s === "ready" ? s : "loading"));
    void getProfileAction({ storeSlug }).then((r) => {
      if (!live) return;
      setWho(r.ok && r.data ? { fullName: r.data.fullName, email: r.data.email } : null);
      setState("ready");
    });
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      live = false;
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, storeSlug, close]);

  async function signOut() {
    close();
    setWho(null);
    setState("idle");
    await logoutCustomerAction({ storeSlug });
    router.push(href("/"));
    router.refresh();
  }

  return (
    <div ref={root} className="relative">
      <button type="button" aria-label="My account" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={className}>
        {who ? (
          <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-medium tracking-wide text-primary-foreground">{initialsOf(who.fullName)}</span>
        ) : (
          <CircleUserRound className="size-[19px]" strokeWidth={1.4} aria-hidden />
        )}
      </button>

      {open ? (
        <div
          data-sf-overlay=""
          role="menu"
          aria-label="Account"
          className="fixed inset-x-3 top-[4.5rem] z-50 max-h-[calc(100svh-5.5rem)] origin-top overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:w-72 sm:origin-top-right animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 overflow-hidden rounded-[min(var(--radius-md),16px)] border border-border bg-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.35)] duration-150"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) close();
          }}
        >
          {state !== "ready" ? (
            <div className="grid gap-3 p-5" aria-busy="true" aria-label="Loading your account">
              <div className="flex items-center gap-3">
                <div className="size-11 animate-pulse rounded-full bg-secondary" />
                <div className="grid flex-1 gap-2">
                  <div className="h-3 w-24 animate-pulse rounded bg-secondary" />
                  <div className="h-3 w-36 animate-pulse rounded bg-secondary" />
                </div>
              </div>
            </div>
          ) : who ? (
            <>
              <div className="flex items-center gap-3 bg-secondary/60 px-5 py-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-[15px] tracking-wide text-primary-foreground" style={{ fontFamily: "var(--sf-font-heading)" }}>
                  {initialsOf(who.fullName)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[1.05rem] leading-tight" style={{ fontFamily: "var(--sf-font-heading)" }}>
                    {who.fullName}
                  </span>
                  <span className="block truncate text-[13px] text-[color:var(--sf-color-muted)]">{who.email}</span>
                </span>
              </div>
              <div className="grid gap-0.5 p-2">
                <Link role="menuitem" href="/account/orders" prefetch={false} className={ITEM}>
                  <Package className="size-4 text-[color:var(--sf-color-muted)] group-hover:text-foreground" aria-hidden />
                  <span className="flex-1">My orders</span>
                  <ChevronRight className="size-4 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                </Link>
                <Link role="menuitem" href="/account/addresses" prefetch={false} className={ITEM}>
                  <MapPin className="size-4 text-[color:var(--sf-color-muted)] group-hover:text-foreground" aria-hidden />
                  <span className="flex-1">Saved addresses</span>
                  <ChevronRight className="size-4 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                </Link>
                <Link role="menuitem" href="/account" prefetch={false} className={ITEM}>
                  <UserRound className="size-4 text-[color:var(--sf-color-muted)] group-hover:text-foreground" aria-hidden />
                  <span className="flex-1">Profile and password</span>
                  <ChevronRight className="size-4 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                </Link>
              </div>
              <div className="border-t border-border p-2">
                <button type="button" role="menuitem" onClick={signOut} className={cn(ITEM, "w-full")}>
                  <LogOut className="size-4 text-[color:var(--sf-color-muted)] group-hover:text-foreground" aria-hidden />
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <div className="grid gap-4 p-5">
              <div>
                <p className="text-[1.15rem] leading-tight" style={{ fontFamily: "var(--sf-font-heading)" }}>
                  Welcome
                </p>
                <p className="mt-1 text-[13px] leading-5 text-[color:var(--sf-color-muted)]">Sign in to follow your orders, save addresses and check out faster.</p>
              </div>
              <div className="grid gap-2">
                <Link role="menuitem" href="/account/login" prefetch={false} className="flex h-11 items-center justify-center gap-2 rounded-[min(var(--radius-md),12px)] bg-primary text-[13px] font-medium uppercase tracking-[0.14em] text-primary-foreground transition-[filter] hover:brightness-110">
                  <LogIn className="size-4" aria-hidden />
                  Sign in
                </Link>
                <Link role="menuitem" href="/account/register" prefetch={false} className="flex h-11 items-center justify-center gap-2 rounded-[min(var(--radius-md),12px)] border border-border text-[13px] font-medium uppercase tracking-[0.14em] transition-colors hover:border-foreground">
                  <UserPlus className="size-4" aria-hidden />
                  Create account
                </Link>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

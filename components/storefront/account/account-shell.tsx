"use client";

import { useCallback } from "react";
import { StoreLink as Link, useStoreHref, useStorePathname } from "@/components/storefront/store-link";
import { Loader2, LogOut, MapPin, Package, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { logoutCustomerAction } from "@/app/s/[slug]/account/actions";
import { cn } from "@/lib/utils";
import { MUTED, PageTitle, SHELL } from "../checkout/checkout-ui";
import type { ActionResult } from "@/types/action";

export const dateTime = (iso: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
export const dateOnly = (iso: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(iso));

const NAV = [
  { href: "/account", label: "Overview", icon: User },
  { href: "/account/orders", label: "Orders", icon: Package },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
];

/** A white, rounded panel of the account area, and its serif title: the one card look every account view shares. */
export const CARD = "rounded-[var(--pg-panel-radius,0px)] border border-border bg-white p-6 shadow-[var(--pg-panel-shadow,none)] sm:p-9";
export const CARD_TITLE = "text-[1.5rem] leading-none";

/**
 * A server action answered "sign in first" (no session, or one the API ended): go to the sign-in page and come back here after.
 * Returns true when it redirected, so the caller stops.
 */
export function useSignInRedirect() {
  const router = useRouter();
  const pathname = useStorePathname();
  const href = useStoreHref();
  return useCallback(
    (r: ActionResult<unknown>) => {
      if (r.ok || r.code !== "UNAUTHENTICATED") return false;
      // `pathname` is the page's store-relative path (no /s/{slug} prefix in either mode); only known account paths are accepted on return.
      router.replace(href(`/account/login?next=${encodeURIComponent(pathname)}`));
      return true;
    },
    [router, pathname, href],
  );
}

/** The signed-in area: title, the small account menu, and sign out. */
export function AccountFrame({ storeSlug, title, crumbs, children }: { storeSlug: string; title: string; crumbs: { label: string; href?: string }[]; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = useStorePathname();
  const href = useStoreHref();

  async function signOut() {
    await logoutCustomerAction({ storeSlug });
    router.push(href("/"));
    router.refresh();
  }

  return (
    <>
      <PageTitle crumbs={[{ label: "Home", href: "/" }, ...crumbs]} title={title} />
      <div className="grid items-start gap-8 pt-8 md:pt-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
        <nav aria-label="Account" className="flex gap-2 overflow-x-auto lg:sticky lg:top-24 lg:grid lg:gap-1 lg:overflow-visible lg:rounded-[var(--pg-panel-radius,0px)] lg:border lg:border-border lg:bg-white lg:p-3 lg:shadow-[var(--pg-panel-shadow,none)]">
          {NAV.map((n) => {
            const active = n.href === "/account" ? pathname === "/account" : pathname.startsWith(n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex shrink-0 items-center gap-3 rounded-[var(--pg-btn-radius,0px)] border px-4 py-2.5 text-[15px] transition-colors lg:border-transparent", active ? "border-foreground bg-foreground text-background" : cn("border-border bg-white hover:text-foreground lg:bg-transparent", MUTED))}
              >
                <Icon className="size-4" aria-hidden />
                {n.label}
              </Link>
            );
          })}
          <button type="button" onClick={signOut} className={cn("flex shrink-0 items-center gap-3 rounded-[var(--pg-btn-radius,0px)] border border-transparent px-4 py-2.5 text-[15px] transition-colors hover:text-foreground lg:mt-2 lg:border-t-border lg:rounded-none", MUTED)}>
            <LogOut className="size-4" aria-hidden />
            Sign out
          </button>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}

export function Skeleton({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={cn("flex h-48 items-center justify-center", className)}>
      <Loader2 className="size-8 animate-spin text-foreground/60" aria-hidden />
    </div>
  );
}

export { SHELL };

"use client";

import { forwardRef, useCallback, useContext, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { StorefrontContext } from "@/components/storefront/engine/context";
import { stripStoreBase, withStoreBase } from "@/lib/storefront/paths";

/**
 * The base path of the store being rendered: "" on its own address, `/s/{slug}` on the platform's shared address, and
 * `undefined` in the editor and theme preview (whose links stay root-relative so the editor can read them). Read from the
 * renderer's StorefrontContext; `undefined` outside it.
 */
export function useStoreBase(): string | undefined {
  const base = useContext(StorefrontContext)?.basePath;
  return typeof base === "string" ? base : undefined;
}

/** A function that writes a storefront path for the current address (see `withStoreBase`). */
export function useStoreHref(): (href: string) => string {
  const base = useStoreBase();
  return useCallback((href: string) => withStoreBase(href, base), [base]);
}

/**
 * The page's store-relative path: `usePathname()` reports the browser's address, which on the shared address carries the
 * `/s/{slug}` prefix ("/s/acme/account/orders"). This gives "/account/orders" in both modes, for active menu items and for
 * return paths (`?next=`), which are always store-relative.
 */
export function useStorePathname(): string {
  const pathname = usePathname() ?? "/";
  return stripStoreBase(pathname, useStoreBase());
}

type LinkProps = ComponentProps<typeof Link>;

/**
 * `next/link` for storefront pages: a root-relative `href` ("/products/x") is written for the current address, so it stays
 * inside the store on the shared `/s/{slug}` address. External URLs, `mailto:`, `tel:`, fragments and paths that already carry
 * the base are left as they are. Every internal storefront link goes through this component (a test enforces it); links that
 * deliberately leave the store for the platform (`/login`, `/dashboard`) must use `next/link` directly.
 */
export const StoreLink = forwardRef<HTMLAnchorElement, LinkProps>(function StoreLink({ href, ...rest }, ref) {
  const base = useStoreBase();
  const target = typeof href === "string" ? withStoreBase(href, base) : href;
  return <Link ref={ref} href={target} {...rest} />;
});

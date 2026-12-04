/**
 * Storefront addresses in both routing modes. Pure (no server or browser APIs) so the proxy-free server code, the client
 * components and the tests share it.
 *
 * - On a store's own address (`{slug}-{publicId}.{root}` or a verified custom domain) the store lives at the root, so its
 *   base path is "" and every internal link stays as written ("/products/x").
 * - On the platform's shared address the store lives under `/s/{slug}`, so internal links need that prefix
 *   ("/s/{slug}/products/x"), otherwise they leave the store.
 *
 * Which mode a request is in is decided by the proxy, never by tenant-specific code (see lib/storefront/base-path.ts).
 * A `base` of `undefined` (the editor and theme preview) or "" means "no prefix".
 */

/** The base path of a store on the platform's shared address. */
export const sharedStoreBase = (slug: string): string => `/s/${encodeURIComponent(slug)}`;

/**
 * `href` as it must be written on a page whose store lives at `base`. Only root-relative paths are prefixed: external URLs,
 * `mailto:`/`tel:` and other schemes, fragments (`#x`), relative paths and protocol-relative URLs (`//host`, `/\host`) are
 * returned unchanged. A path that already carries the base is not prefixed again. Query strings and fragments are kept.
 */
export function withStoreBase(href: string, base: string | null | undefined): string {
  if (!base || typeof href !== "string") return href;
  if (!href.startsWith("/")) return href; // https:, mailto:, tel:, #fragment, relative
  if (href[1] === "/" || href[1] === "\\") return href; // protocol-relative: another host
  if (hasBase(href, base)) return href;
  // "/", "/?q", "/#top" are the store's home: the base itself, not "{base}/".
  if (href === "/" || href[1] === "?" || href[1] === "#") return `${base}${href.slice(1)}`;
  return `${base}${href}`;
}

/**
 * The store-relative path of `pathname` (as `usePathname()` reports the browser's address): "/s/acme/account" gives "/account"
 * and "/s/acme" gives "/". Unchanged when there is no base or the path is not under it.
 */
export function stripStoreBase(pathname: string, base: string | null | undefined): string {
  if (!base || typeof pathname !== "string") return pathname;
  if (pathname === base) return "/";
  if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length) || "/";
  return pathname;
}

/** True when `href` is the base itself or a path under it (followed by "/", "?" or "#"), so it must not be prefixed again. */
function hasBase(href: string, base: string): boolean {
  if (!href.startsWith(base)) return false;
  const next = href[base.length];
  return next === undefined || next === "/" || next === "?" || next === "#";
}

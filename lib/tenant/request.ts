import "server-only";
import { headers } from "next/headers";
import { isStoreLabel, storeAddress, storeSlugFromHost, STORE_HEADER, type StoreAddress, type StoreAddressKind } from "@/lib/tenant/host";

/**
 * The store named by the request's host (<store>.<root domain>), or null on the main domain.
 * The value comes from a header that proxy.ts deletes from every incoming request and then sets
 * only from the Host header, so a browser cannot forge it. It selects WHICH workspace to show;
 * membership is still verified in the database and by RLS.
 */
export async function getRequestStoreSlug(): Promise<string | null> {
  try {
    const value = (await headers()).get(STORE_HEADER);
    return isStoreLabel(value) ? value : null;
  } catch {
    return null; // outside a request (scripts, some tests)
  }
}

/**
 * True when the request is for a store's own address: a store host (<store>.<root domain>) by its Host, or a customer's own domain by the
 * proxy's trusted store header (the proxy sets it only for a domain the API verified, and removes any copy the browser sent). The Host test
 * does not depend on the proxy's header, so it stays the safe test for "must this request be sent to a store host?": a wrong "no" would
 * bounce an owner who is already on their store host back to the main site's redirect, in a loop. The header only ADDS the custom-domain
 * case, where the Host is not under the root domain; a request without it is judged by its Host alone, exactly as before.
 *
 * This is what makes sign-in admit only members of the store on such an address (see loginAction).
 */
export async function isStoreHostRequest(): Promise<boolean> {
  try {
    const host = (await headers()).get("host");
    if (storeSlugFromHost(host, process.env.NEXT_PUBLIC_ROOT_DOMAIN) !== null) return true;
  } catch {
    return false;
  }
  return (await getRequestStoreSlug()) !== null;
}

/**
 * True when the request arrived on a customer's OWN domain: the proxy vouched for a store (its trusted header) and the Host is not one of the
 * generated store hosts under the root domain. Used where the two kinds of address must be told apart, e.g. a server action may not redirect
 * on a custom domain (see loginAction).
 */
export async function isCustomDomainRequest(): Promise<boolean> {
  try {
    const host = (await headers()).get("host");
    if (storeSlugFromHost(host, process.env.NEXT_PUBLIC_ROOT_DOMAIN) !== null) return false;
  } catch {
    return false;
  }
  return (await getRequestStoreSlug()) !== null;
}

/**
 * True only when the request's Host IS the configured root domain (the StoreForge platform site). Anything else (a store host, or the
 * server's own address during a server action's internal render) is not the main site, so nothing may be redirected away from it.
 */
export async function isMainHostRequest(): Promise<boolean> {
  try {
    const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
    const host = (await headers()).get("host")?.trim().toLowerCase();
    return Boolean(root && host && host === root);
  } catch {
    return false;
  }
}

/**
 * The current store's address for the request the admin is on (see storeAddress). One place decides platform / store host / custom domain, using
 * the same tests as isCustomDomainRequest, so no component needs to look at the Host itself.
 */
export async function getStoreAddress(store: { slug: string; publicId?: string | null }): Promise<StoreAddress> {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  let requestHost: string | null = null;
  try {
    requestHost = (await headers()).get("host");
  } catch {
    // outside a request: treated as the platform address
  }
  const kind: StoreAddressKind = (await isCustomDomainRequest()) ? "custom-domain" : storeSlugFromHost(requestHost, rootDomain) !== null ? "store-host" : "platform";
  return storeAddress({ slug: store.slug, publicId: store.publicId, rootDomain, kind, requestHost });
}

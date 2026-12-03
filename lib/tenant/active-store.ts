import { cache } from "react";

/**
 * The store the current request is working on, when it is not simply the organization's primary one.
 *
 * A dashboard opened on a store's own host (`<slug>-<id>.<root>/dashboard`) works on THAT store. The host only selects it: the store is
 * found through the API among the signed-in member's own organizations (`GET /stores/by-slug/:slug`), then remembered here for the rest of
 * the request so every API call of the page or server action sends it as `X-Store-Id`. The API looks the id up inside the organization
 * again and answers "not found" for a foreign or archived store; it never falls back to another store.
 *
 * Request-scoped (`cache`), so one request can never see another's store; outside a request it simply remembers nothing.
 */
const holder = cache(() => ({ organizationId: null as string | null, storeId: null as string | null }));

export function setActiveStore(organizationId: string, storeId: string): void {
  const h = holder();
  h.organizationId = organizationId;
  h.storeId = storeId;
}

/** The selected store, only for calls made for the organization it belongs to. */
export function activeStoreIdFor(organizationId: string | undefined): string | null {
  const h = holder();
  return organizationId && h.organizationId === organizationId ? h.storeId : null;
}

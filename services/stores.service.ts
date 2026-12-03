import "server-only";
import {
  addStoreDomainApi,
  archiveStoreApi,
  checkSlugApi,
  createStoreApi,
  getStoreByIdApi,
  getStoreUsageApi,
  listStoreDomainsApi,
  listStoreMembersApi,
  listStoresApi,
  removeStoreDomainApi,
  restoreStoreApi,
  setPrimaryDomainApi,
  setStoreMembersApi,
  updateStoreByIdApi,
  verifyStoreDomainApi,
  type ManagedStoreApi,
  type StoreMemberApi,
  type StoreDomainApi,
  type StoreUsageApi,
  type VerifyDomainApi,
} from "@/lib/api/endpoints/stores-api";
import { AppError } from "@/lib/errors";
import { PAGE_SIZE } from "@/lib/validations/catalog";
import { normalizeDomainInput, type CreateStoreInput, type EditStoreInput, type StoreListQuery } from "@/lib/validations/stores";
import { withTenant } from "@/lib/tenant/with-tenant";

/**
 * Multi-store management for the ACTIVE organization, served by the StoreForge API (`/stores`).
 *
 * The organization is never an input: it comes from the signed-in member's verified workspace (`withTenant`), the API resolves it from
 * the session again and answers "not found" for a store id of another organization. Whether archived stores count toward the plan, and
 * what the plan allows, is decided by the API only; the screens just show it.
 */
export type { StoreMemberApi as StoreMember, ManagedStoreApi as ManagedStore, StoreDomainApi as StoreDomain, StoreUsageApi as StoreUsage, VerifyDomainApi as VerifyDomainResult };

export const STORES_PAGE_SIZE = PAGE_SIZE;

export async function listStores(query: StoreListQuery) {
  const res = await withTenant("dashboard:view", (org) =>
    listStoresApi(org, { page: query.page, limit: STORES_PAGE_SIZE, status: query.status === "any" ? "all" : query.status, search: query.q || undefined, sortBy: "createdAt", sortOrder: "desc" }),
  );
  return { items: res.items, total: res.meta.total, page: res.meta.page };
}

/** Every store that is not archived, for the store switcher (the first 100 are plenty for a menu). */
export async function listSwitchableStores(): Promise<ManagedStoreApi[]> {
  return (await withTenant("dashboard:view", (org) => listStoresApi(org, { limit: 100, status: "active", sortBy: "createdAt", sortOrder: "asc" }))).items;
}

export const getStoreById = (storeId: string) => withTenant("dashboard:view", (org) => getStoreByIdApi(org, storeId));

/** The store, or null when it does not exist or belongs to another organization (the API answers 404 for both). */
export async function findStore(storeId: string): Promise<ManagedStoreApi | null> {
  try {
    return await getStoreById(storeId);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}
export const getStoreUsage = () => withTenant("dashboard:view", (org) => getStoreUsageApi(org));
export const isSlugAvailable = async (slug: string) => (await withTenant("dashboard:view", (org) => checkSlugApi(org, slug))).available;

export const createStore = (input: CreateStoreInput) =>
  withTenant("store:manage", (org) =>
    createStoreApi(org, { name: input.name, ...(input.slug ? { slug: input.slug } : {}), description: input.description || null, currency: input.currency, timezone: input.timezone }),
  );

export const updateStore = (storeId: string, input: EditStoreInput) =>
  withTenant("store:manage", (org) =>
    updateStoreByIdApi(org, storeId, {
      name: input.name,
      slug: input.slug,
      description: input.description || null,
      contactEmail: input.contactEmail || null,
      contactPhone: input.contactPhone || null,
      currency: input.currency,
      timezone: input.timezone,
    }),
  );

export const setStoreRedirect = (storeId: string, redirectToPrimaryDomain: boolean) => withTenant("store:manage", (org) => updateStoreByIdApi(org, storeId, { redirectToPrimaryDomain }));
export const archiveStore = (storeId: string) => withTenant("store:manage", (org) => archiveStoreApi(org, storeId));
export const restoreStore = (storeId: string) => withTenant("store:manage", (org) => restoreStoreApi(org, storeId));

export const listStoreDomains = (storeId: string) => withTenant("dashboard:view", (org) => listStoreDomainsApi(org, storeId));
export const addStoreDomain = (storeId: string, domain: string) => withTenant("store:manage", (org) => addStoreDomainApi(org, storeId, normalizeDomainInput(domain)));
export const setPrimaryDomain = (storeId: string, domainId: string, isPrimary: boolean) => withTenant("store:manage", (org) => setPrimaryDomainApi(org, storeId, domainId, isPrimary));
export const removeStoreDomain = (storeId: string, domainId: string) => withTenant("store:manage", (org) => removeStoreDomainApi(org, storeId, domainId));
export const verifyStoreDomain = (storeId: string, domainId: string) => withTenant("store:manage", (org) => verifyStoreDomainApi(org, storeId, domainId));

/** Who may work in a store. Owner only: it decides what each store's team can see (`members:manage` is the Owner permission). */
export const listStoreMembers = (storeId: string) => withTenant("members:manage", (org) => listStoreMembersApi(org, storeId));
export const setStoreMembers = (storeId: string, userIds: string[]) => withTenant("members:manage", (org) => setStoreMembersApi(org, storeId, userIds));

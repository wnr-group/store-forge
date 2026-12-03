import "server-only";
import { apiRequest, type PageMeta } from "@/lib/api/client";

/** `/stores` of the StoreForge API (multi-store management). Dates are ISO strings. */
export type ManagedStoreApi = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoPath: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  currency: string;
  timezone: string;
  /** `archived` stores are hidden from their public address and do not count toward the plan. */
  status: "active" | "inactive" | "suspended" | "archived";
  currencyLocked: boolean;
  createdAt: string;
  updatedAt: string;
  /** The generated host label (`{slug}-{publicId}`): the store is always reachable at `{subdomain}.{root domain}`. */
  subdomain: string;
  archivedAt: string | null;
  redirectToPrimaryDomain: boolean;
  domainCount: number;
  primaryDomain: string | null;
};

export type StoreUsageApi = {
  planCode: string;
  planName: string;
  subscriptionStatus: string;
  /** Stores that count toward the plan (not archived). */
  used: number;
  archived: number;
  /** `null` = unlimited. */
  max: number | null;
  softLimit: number | null;
  remaining: number | null;
  canCreate: boolean;
  limitReached: boolean;
};

export type StoreListFilter = "active" | "archived" | "all";

export type CreateStoreApiInput = { name: string; slug?: string; description?: string | null; currency?: string; timezone?: string };
export type UpdateStoreApiInput = Partial<{
  name: string;
  slug: string;
  description: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  currency: string;
  timezone: string;
  logoPath: string | null;
  redirectToPrimaryDomain: boolean;
}>;

export type DnsRecordApi = { type: string; name: string; value: string };
export type StoreDomainApi = {
  id: string;
  storeId: string;
  domain: string;
  isPrimary: boolean;
  /** Ownership: has the DNS TXT record been found? */
  verificationStatus: "pending" | "verified" | "failed";
  verifiedAt: string | null;
  /** Routing, separate from ownership: `dns_detected` = DNS points at the host, `active` = HTTPS serves the store. */
  routingStatus: "pending" | "dns_detected" | "active";
  lastCheckedAt: string | null;
  createdAt: string;
  dns: { ownership: DnsRecordApi; routing: { a: DnsRecordApi; cname: DnsRecordApi }; hostingNote: string };
};
export type VerifyDomainApi = { domain: StoreDomainApi; ownership: "verified" | "not_found" | "lookup_failed" | "already_verified"; message: string };

/** Who may work in a store (`GET/PUT /stores/:storeId/members`, Owner only). The Owner always has access. */
export type StoreMemberApi = { userId: string; fullName: string | null; email: string; role: string; hasAccess: boolean };

export const listStoresApi = async (organizationId: string, query: { page?: number; limit?: number; status?: StoreListFilter; search?: string; sortBy?: "createdAt" | "name"; sortOrder?: "asc" | "desc" } = {}) => {
  const res = await apiRequest<ManagedStoreApi[]>("/stores", { organizationId, query });
  return { items: res.data, meta: res.meta as PageMeta };
};
export const getStoreByIdApi = async (organizationId: string, storeId: string) => (await apiRequest<ManagedStoreApi>(`/stores/${storeId}`, { organizationId })).data;
/** The store of this organization with that address (a dashboard opened on the store's own host). */
export const getStoreBySlugApi = async (organizationId: string, slug: string) => (await apiRequest<ManagedStoreApi>(`/stores/by-slug/${encodeURIComponent(slug)}`, { organizationId })).data;
export const createStoreApi = async (organizationId: string, input: CreateStoreApiInput) => (await apiRequest<ManagedStoreApi>("/stores", { method: "POST", json: input, organizationId })).data;
export const updateStoreByIdApi = async (organizationId: string, storeId: string, input: UpdateStoreApiInput) =>
  (await apiRequest<ManagedStoreApi>(`/stores/${storeId}`, { method: "PATCH", json: input, organizationId })).data;
export const archiveStoreApi = async (organizationId: string, storeId: string) => (await apiRequest<ManagedStoreApi>(`/stores/${storeId}`, { method: "DELETE", organizationId })).data;
export const restoreStoreApi = async (organizationId: string, storeId: string) => (await apiRequest<ManagedStoreApi>(`/stores/${storeId}/restore`, { method: "POST", organizationId })).data;
export const getStoreUsageApi = async (organizationId: string) => (await apiRequest<StoreUsageApi>("/stores/usage", { organizationId })).data;
export const checkSlugApi = async (organizationId: string, slug: string) => (await apiRequest<{ slug: string; available: boolean }>("/stores/slug-availability", { organizationId, query: { slug } })).data;

export const listStoreDomainsApi = async (organizationId: string, storeId: string) => (await apiRequest<StoreDomainApi[]>(`/stores/${storeId}/domains`, { organizationId })).data;
export const addStoreDomainApi = async (organizationId: string, storeId: string, domain: string) =>
  (await apiRequest<StoreDomainApi>(`/stores/${storeId}/domains`, { method: "POST", json: { domain }, organizationId })).data;
export const setPrimaryDomainApi = async (organizationId: string, storeId: string, domainId: string, isPrimary: boolean) =>
  (await apiRequest<StoreDomainApi>(`/stores/${storeId}/domains/${domainId}`, { method: "PATCH", json: { isPrimary }, organizationId })).data;
export const removeStoreDomainApi = async (organizationId: string, storeId: string, domainId: string) => {
  await apiRequest<null>(`/stores/${storeId}/domains/${domainId}`, { method: "DELETE", organizationId });
};
export const verifyStoreDomainApi = async (organizationId: string, storeId: string, domainId: string) =>
  (await apiRequest<VerifyDomainApi>(`/stores/${storeId}/domains/${domainId}/verify`, { method: "POST", organizationId, timeoutMs: 30_000 })).data;

export const listStoreMembersApi = async (organizationId: string, storeId: string) => (await apiRequest<StoreMemberApi[]>(`/stores/${storeId}/members`, { organizationId })).data;
export const setStoreMembersApi = async (organizationId: string, storeId: string, userIds: string[]) =>
  (await apiRequest<StoreMemberApi[]>(`/stores/${storeId}/members`, { method: "PUT", json: { userIds }, organizationId })).data;

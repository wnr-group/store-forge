import "server-only";
import { isRole } from "@/lib/auth/permissions";
import { getCurrentOrganizationApi, listMyOrganizationsApi, type OrganizationSummaryApi } from "@/lib/api/endpoints/organization-api";
import { getStoreByIdApi, getStoreBySlugApi } from "@/lib/api/endpoints/stores-api";
import { setActiveStore } from "@/lib/tenant/active-store";
import type { StoreApi } from "@/lib/api/endpoints/store-api";
import type { MemberPermissions } from "@/lib/domain/enums";
import { AppError } from "@/lib/errors";
import { resolveActiveTenant } from "@/lib/tenant/resolve";
import type { Store } from "@/services/store.service";
import type { TenantMembership } from "@/services/tenant.service";

export type WorkspaceData = { memberships: TenantMembership[]; active: TenantMembership | null; store: Store | null };

const toMembership = (o: OrganizationSummaryApi): TenantMembership => ({
  tenant: { id: o.id, name: o.name, slug: o.slug, publicId: o.publicId },
  role: o.role as TenantMembership["role"],
  permissions: o.permissions as MemberPermissions,
  joinedAt: new Date(o.joinedAt),
});

const toStore = (s: StoreApi, tenantId: string): Store => ({
  id: s.id,
  tenantId,
  name: s.name,
  slug: s.slug,
  description: s.description,
  logoUrl: s.logoPath,
  metaTitle: s.metaTitle ?? null,
  metaDescription: s.metaDescription ?? null,
  contactEmail: s.contactEmail,
  contactPhone: s.contactPhone,
  currency: s.currency,
  timezone: s.timezone,
  status: s.status as Store["status"],
  createdAt: new Date(s.createdAt),
  updatedAt: new Date(s.updatedAt),
});

/**
 * Memberships, the active tenant and its primary store, all from the StoreForge API.
 *
 * `storeSlug` (the host's store) and `preferredId` (the cookie) only SELECT among the memberships the API returned; the
 * API verifies membership again for every call that names an organization. A forged id or slug matches nothing.
 *
 * On a store host the slug is looked up among the stores of each of the user's organizations
 * (`GET /stores/by-slug/:slug`, in parallel): ANY non-archived store of the organization matches, not only the primary one, so every
 * store of a multi-store organization has its own dashboard host. The matched store is remembered for the request (see
 * lib/tenant/active-store.ts) so the API calls that follow act on it. Off a store host the first store of the organization is remembered the
 * same way: the API refuses a store-specific request that names no store. There is no endpoint that maps a store address to an
 * organization for a signed-in member, so this costs one call per membership.
 */
export async function loadWorkspaceViaApi(storeSlug: string | null, preferredId: string | undefined, preferredStoreId?: string): Promise<WorkspaceData> {
  const memberships = (await listMyOrganizationsApi()).filter((o) => isRole(o.role)).map(toMembership);
  if (memberships.length === 0) return { memberships, active: null, store: null };

  if (storeSlug) {
    const looked = await Promise.all(
      memberships.map(async (m) => {
        try {
          return { m, store: await getStoreBySlugApi(m.tenant.id, storeSlug) };
        } catch (error) {
          // A suspended organization or a revoked membership simply does not match this host.
          if (error instanceof AppError && (error.code === "FORBIDDEN" || error.code === "NOT_FOUND")) return { m, store: null };
          throw error;
        }
      }),
    );
    const hit = looked.find((l) => l.store?.slug === storeSlug);
    if (hit?.store) setActiveStore(hit.m.tenant.id, hit.store.id);
    return { memberships, active: hit?.m ?? null, store: hit?.store ? toStore(hit.store, hit.m.tenant.id) : null };
  }

  const active = resolveActiveTenant(memberships, preferredId);
  if (!active) return { memberships, active: null, store: null };
  // On a single-host deployment (no store addresses) the shopper-chosen store, remembered in a cookie, is used when it still belongs to
  // this organization and is not archived; the API answers "not found" for anything else and the first store is used instead.
  if (preferredStoreId) {
    const chosen = await getStoreByIdApi(active.tenant.id, preferredStoreId).catch(() => null);
    if (chosen && chosen.status !== "archived") {
      setActiveStore(active.tenant.id, chosen.id);
      return { memberships, active, store: toStore(chosen, active.tenant.id) };
    }
  }
  const current = await getCurrentOrganizationApi(active.tenant.id);
  // Every store-specific API call must name its store. Off a store host the dashboard works on the organization's first store (the one this
  // call reports); the API still checks the caller's access to it.
  if (current.store) setActiveStore(active.tenant.id, current.store.id);
  return { memberships, active, store: current.store ? toStore(current.store, active.tenant.id) : null };
}

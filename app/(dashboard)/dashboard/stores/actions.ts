"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/app";
import { run } from "@/lib/actions/run";
import { AppError } from "@/lib/errors";
import { invalidateStorefront } from "@/lib/storefront/cache";
import { requireActiveTenant, setActiveStoreCookie } from "@/lib/tenant/context";
import { storeDashboardUrl } from "@/lib/tenant/open-store";
import { storeSlugSchema } from "@/lib/validations/company";
import { parseInput } from "@/lib/validations/parse";
import { createStoreSchema, domainInputSchema, editStoreSchema, storeIdSchema, storeMembersSchema } from "@/lib/validations/stores";
import {
  addStoreDomain,
  archiveStore,
  createStore,
  getStoreById,
  isSlugAvailable,
  removeStoreDomain,
  restoreStore,
  setPrimaryDomain,
  setStoreMembers,
  setStoreRedirect,
  updateStore,
  verifyStoreDomain,
} from "@/services/stores.service";

/**
 * Server actions of the store manager. Every id from the browser is only a request: the service sends it to the API together with the
 * organization of the signed-in member's verified workspace, and the API answers "not found" for a store or domain of anyone else.
 * Whether the plan has room, who may archive and what a domain's state is are decided by the API; nothing here trusts the screen.
 */

const refresh = () => {
  revalidatePath(ROUTES.stores, "layout");
  revalidatePath(ROUTES.dashboard, "layout"); // the store switcher and plan notices live in the layout
};

export async function createStoreAction(input: unknown) {
  return run(
    async () => {
      const store = await createStore(parseInput(createStoreSchema, input));
      refresh();
      return { id: store.id };
    },
    { operation: "stores.create" },
  );
}

export async function updateStoreAction(storeId: unknown, input: unknown) {
  return run(
    async () => {
      const store = await updateStore(parseInput(storeIdSchema, storeId), parseInput(editStoreSchema, input));
      await invalidateStorefront(store.slug);
      refresh();
    },
    { operation: "stores.update" },
  );
}

export async function archiveStoreAction(storeId: unknown) {
  return run(
    async () => {
      const store = await archiveStore(parseInput(storeIdSchema, storeId));
      await invalidateStorefront(store.slug);
      refresh();
    },
    { operation: "stores.archive" },
  );
}

export async function restoreStoreAction(storeId: unknown) {
  return run(
    async () => {
      const store = await restoreStore(parseInput(storeIdSchema, storeId));
      await invalidateStorefront(store.slug);
      refresh();
    },
    { operation: "stores.restore" },
  );
}

/** Live "is this address free" while typing. Only a valid address is sent on; the API checks again when the store is saved. */
export async function checkSlugAction(slug: unknown) {
  return run(async () => ({ available: await isSlugAvailable(parseInput(storeSlugSchema, slug)) }));
}

/**
 * The address of a store's own dashboard (with a one-time sign-in code), which is how the dashboard switches to another store. Without store
 * addresses (a single-host deployment) the store is selected on the same address instead (`switched`), through a cookie the API re-verifies.
 */
export async function openStoreDashboardAction(storeId: unknown) {
  return run(async () => {
    const id = parseInput(storeIdSchema, storeId);
    const [tenant, store] = await Promise.all([requireActiveTenant("dashboard:view"), getStoreById(id)]);
    if (store.status === "archived") throw new AppError("CONFLICT", "This store is archived. Restore it to open its dashboard.");
    const url = await storeDashboardUrl({ slug: store.slug, publicId: tenant.tenant.publicId });
    if (url) return { url, switched: false };
    // No store addresses on this deployment: stay on this address and make this the store the dashboard works on.
    await setActiveStoreCookie(store.id);
    refresh();
    return { url: null, switched: true };
  });
}

// --- Domains ----------------------------------------------------------------------------------------------------------------

export async function addDomainAction(storeId: unknown, input: unknown) {
  return run(
    async () => {
      const { domain } = parseInput(domainInputSchema, input);
      const added = await addStoreDomain(parseInput(storeIdSchema, storeId), domain);
      refresh();
      return added;
    },
    { operation: "stores.domain.add" },
  );
}

export async function verifyDomainAction(storeId: unknown, domainId: unknown) {
  return run(
    async () => {
      const result = await verifyStoreDomain(parseInput(storeIdSchema, storeId), parseInput(storeIdSchema, domainId));
      refresh();
      return result;
    },
    { operation: "stores.domain.verify" },
  );
}

export async function setPrimaryDomainAction(storeId: unknown, domainId: unknown, isPrimary: unknown) {
  return run(
    async () => {
      await setPrimaryDomain(parseInput(storeIdSchema, storeId), parseInput(storeIdSchema, domainId), isPrimary === true);
      refresh();
    },
    { operation: "stores.domain.primary" },
  );
}

export async function removeDomainAction(storeId: unknown, domainId: unknown) {
  return run(
    async () => {
      await removeStoreDomain(parseInput(storeIdSchema, storeId), parseInput(storeIdSchema, domainId));
      refresh();
    },
    { operation: "stores.domain.remove" },
  );
}

export async function setRedirectAction(storeId: unknown, enabled: unknown) {
  return run(
    async () => {
      const store = await setStoreRedirect(parseInput(storeIdSchema, storeId), enabled === true);
      await invalidateStorefront(store.slug);
      refresh();
    },
    { operation: "stores.redirect" },
  );
}

/** The Owner chooses who may work in a store. The API refuses anyone else and people of other organizations; the Owner is never in the list. */
export async function setStoreMembersAction(storeId: unknown, input: unknown) {
  return run(
    async () => {
      const { userIds } = parseInput(storeMembersSchema, input);
      const members = await setStoreMembers(parseInput(storeIdSchema, storeId), userIds);
      revalidatePath(ROUTES.stores, "layout");
      return members;
    },
    { operation: "stores.members" },
  );
}

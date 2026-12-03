import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { createStoreSchema, domainInputSchema, editStoreSchema, normalizeDomainInput, storeListQuerySchema, storeMembersSchema } from "@/lib/validations/stores";

/** Multi-store management: the service sends the verified organization (never one from the caller), checks the permission first and maps the filters. */

const ORG = "11111111-1111-4111-8111-111111111111";
const STORE = "22222222-2222-4222-8222-222222222222";
const DOMAIN = "33333333-3333-4333-8333-333333333333";

const requireActiveTenant = vi.fn<(permission?: string) => Promise<{ tenant: { id: string } }>>(async () => ({ tenant: { id: ORG } }));
vi.mock("@/lib/tenant/context", () => ({ requireActiveTenant: (p?: string) => requireActiveTenant(p), requireTenantRole: vi.fn() }));

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), archive: vi.fn(), restore: vi.fn(), addDomain: vi.fn(), verify: vi.fn(), primary: vi.fn(), remove: vi.fn(), domains: vi.fn(), usage: vi.fn(), slug: vi.fn(), members: vi.fn(), setMembers: vi.fn() }));
vi.mock("@/lib/api/endpoints/stores-api", () => ({
  listStoresApi: (...a: unknown[]) => api.list(...a),
  getStoreByIdApi: (...a: unknown[]) => api.get(...a),
  createStoreApi: (...a: unknown[]) => api.create(...a),
  updateStoreByIdApi: (...a: unknown[]) => api.update(...a),
  archiveStoreApi: (...a: unknown[]) => api.archive(...a),
  restoreStoreApi: (...a: unknown[]) => api.restore(...a),
  addStoreDomainApi: (...a: unknown[]) => api.addDomain(...a),
  verifyStoreDomainApi: (...a: unknown[]) => api.verify(...a),
  setPrimaryDomainApi: (...a: unknown[]) => api.primary(...a),
  removeStoreDomainApi: (...a: unknown[]) => api.remove(...a),
  listStoreDomainsApi: (...a: unknown[]) => api.domains(...a),
  getStoreUsageApi: (...a: unknown[]) => api.usage(...a),
  checkSlugApi: (...a: unknown[]) => api.slug(...a),
  listStoreMembersApi: (...a: unknown[]) => api.members(...a),
  setStoreMembersApi: (...a: unknown[]) => api.setMembers(...a),
}));

beforeEach(() => {
  vi.clearAllMocks();
  requireActiveTenant.mockImplementation(async () => ({ tenant: { id: ORG } }));
});

describe("stores.service", () => {
  it("lists with the verified organization, maps 'any' to the API's 'all' and reports the API's total", async () => {
    const { listStores, STORES_PAGE_SIZE } = await import("@/services/stores.service");
    api.list.mockResolvedValue({ items: [{ id: STORE }], meta: { page: 2, limit: STORES_PAGE_SIZE, total: 41, totalPages: 3 } });
    const result = await listStores(storeListQuerySchema.parse({ status: "any", q: " shoes ", page: "2" }));
    expect(api.list).toHaveBeenCalledWith(ORG, { page: 2, limit: STORES_PAGE_SIZE, status: "all", search: "shoes", sortBy: "createdAt", sortOrder: "desc" });
    expect(result).toEqual({ items: [{ id: STORE }], total: 41, page: 2 });
    expect(requireActiveTenant).toHaveBeenCalledWith("dashboard:view");
  });

  it("checks store:manage before any change, and sends nothing when the permission is refused", async () => {
    const { createStore, archiveStore, restoreStore, addStoreDomain, setPrimaryDomain, removeStoreDomain, verifyStoreDomain, setStoreRedirect } = await import("@/services/stores.service");
    requireActiveTenant.mockRejectedValue(new AppError("FORBIDDEN", "no"));
    const calls = [
      () => createStore(createStoreSchema.parse({ name: "Shop", currency: "INR", timezone: "UTC" })),
      () => archiveStore(STORE),
      () => restoreStore(STORE),
      () => addStoreDomain(STORE, "a.example.com"),
      () => setPrimaryDomain(STORE, DOMAIN, true),
      () => removeStoreDomain(STORE, DOMAIN),
      () => verifyStoreDomain(STORE, DOMAIN),
      () => setStoreRedirect(STORE, true),
    ];
    for (const call of calls) await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
    for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled();
    expect(requireActiveTenant).toHaveBeenCalledTimes(calls.length);
    expect(requireActiveTenant.mock.calls.every(([p]) => p === "store:manage")).toBe(true);
  });

  it("creates a store with the typed fields only: no organization or tenant id, and no address when none was typed", async () => {
    const { createStore } = await import("@/services/stores.service");
    api.create.mockResolvedValue({ id: STORE });
    await createStore(createStoreSchema.parse({ name: "  Gamma  ", slug: "", description: "", currency: "inr", timezone: "Europe/Berlin" }));
    expect(api.create).toHaveBeenCalledWith(ORG, { name: "Gamma", description: null, currency: "INR", timezone: "Europe/Berlin" });
    await createStore(createStoreSchema.parse({ name: "Gamma", slug: "Gamma-Outlet", currency: "INR", timezone: "UTC" }));
    expect(api.create.mock.calls[1][1]).toMatchObject({ slug: "gamma-outlet" });
  });

  it("sends the domain normalized, for the named store", async () => {
    const { addStoreDomain } = await import("@/services/stores.service");
    await addStoreDomain(STORE, " HTTPS://WWW.Electronics.com/shop ");
    expect(api.addDomain).toHaveBeenCalledWith(ORG, STORE, "www.electronics.com");
  });

  it("finds a store, or null when the API says it is not found (another organization's id looks the same)", async () => {
    const { findStore } = await import("@/services/stores.service");
    api.get.mockResolvedValueOnce({ id: STORE });
    expect(await findStore(STORE)).toEqual({ id: STORE });
    api.get.mockRejectedValueOnce(new AppError("NOT_FOUND", "That store could not be found."));
    expect(await findStore(STORE)).toBeNull();
    api.get.mockRejectedValueOnce(new AppError("UNKNOWN", "boom"));
    await expect(findStore(STORE)).rejects.toMatchObject({ code: "UNKNOWN" });
  });
});

describe("who works in a store", () => {
  const PERSON = "44444444-4444-4444-8444-444444444444";

  it("asks for the Owner's permission and names the verified organization, never one from the caller", async () => {
    const { listStoreMembers, setStoreMembers } = await import("@/services/stores.service");
    api.members.mockResolvedValue([]);
    api.setMembers.mockResolvedValue([]);
    await listStoreMembers(STORE);
    await setStoreMembers(STORE, [PERSON]);
    expect(requireActiveTenant.mock.calls.map(([p]) => p)).toEqual(["members:manage", "members:manage"]);
    expect(api.members).toHaveBeenCalledWith(ORG, STORE);
    expect(api.setMembers).toHaveBeenCalledWith(ORG, STORE, [PERSON]);
  });

  it("sends nothing when the permission is refused", async () => {
    const { listStoreMembers, setStoreMembers } = await import("@/services/stores.service");
    requireActiveTenant.mockRejectedValue(new AppError("FORBIDDEN", "no"));
    await expect(listStoreMembers(STORE)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setStoreMembers(STORE, [PERSON])).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(api.members).not.toHaveBeenCalled();
    expect(api.setMembers).not.toHaveBeenCalled();
  });

  it("accepts a list of people and an empty one (nobody but the Owner), and refuses anything that is not an id", () => {
    expect(storeMembersSchema.safeParse({ userIds: [PERSON] }).success).toBe(true);
    expect(storeMembersSchema.safeParse({ userIds: [] }).success).toBe(true);
    expect(storeMembersSchema.safeParse({ userIds: ["not-an-id"] }).success).toBe(false);
    expect(storeMembersSchema.safeParse({ userIds: Array(501).fill(PERSON) }).success).toBe(false);
    expect(storeMembersSchema.safeParse({}).success).toBe(false);
  });
});

describe("store and domain input", () => {
  it("normalizes what people type the way the API does", () => {
    expect(normalizeDomainInput("  HTTP://Shop.Example.COM./x?y#z ")).toBe("shop.example.com");
    expect(normalizeDomainInput("electronics.com")).toBe("electronics.com");
  });

  it.each(["www.electronics.com", "https://electronics.com/", "shop.example.co.uk", "ELECTRONICS.COM"])("accepts the domain %s", (domain) => {
    expect(domainInputSchema.safeParse({ domain }).success).toBe(true);
  });

  it.each([["", "Enter a domain name."], ["shop.com:8080", "without a port"], ["localhost", "not a valid domain"], ["192.168.0.1", "not a valid domain"], ["not a domain", "not a valid domain"], ["a..b.com", "not a valid domain"]])(
    "refuses %j",
    (domain, message) => {
      const result = domainInputSchema.safeParse({ domain });
      expect(result.success).toBe(false);
      expect(JSON.stringify(result.error?.issues)).toContain(message);
    },
  );

  it("validates a new store: an empty address is fine (the API derives one), a reserved or malformed one is not", () => {
    const base = { name: "Gamma", currency: "INR", timezone: "UTC" };
    expect(createStoreSchema.safeParse({ ...base, slug: "" }).success).toBe(true);
    expect(createStoreSchema.safeParse({ ...base }).success).toBe(true);
    expect(createStoreSchema.safeParse({ ...base, slug: "admin" }).success).toBe(false);
    expect(createStoreSchema.safeParse({ ...base, slug: "Bad_Slug" }).success).toBe(false);
    expect(createStoreSchema.safeParse({ ...base, name: "x" }).success).toBe(false);
    expect(createStoreSchema.safeParse({ ...base, currency: "ZZZ" }).success).toBe(false);
    expect(createStoreSchema.safeParse({ ...base, timezone: "Mars/Base" }).success).toBe(false);
  });

  it("validates an edited store like the store settings, without the logo", () => {
    const ok = { name: "Gamma", slug: "gamma-outlet", description: "", contactEmail: "", contactPhone: "", currency: "INR", timezone: "UTC" };
    expect(editStoreSchema.safeParse(ok).success).toBe(true);
    expect(editStoreSchema.safeParse({ ...ok, slug: "" }).success).toBe(false);
    expect(editStoreSchema.safeParse({ ...ok, contactEmail: "nope" }).success).toBe(false);
  });

  it("reads list filters from the URL and falls back to the defaults for junk", () => {
    expect(storeListQuerySchema.parse({})).toEqual({ status: "active", q: "", page: 1 });
    expect(storeListQuerySchema.parse({ status: "archived", q: "gam", page: "3" })).toEqual({ status: "archived", q: "gam", page: 3 });
    expect(storeListQuerySchema.parse({ status: "everything", page: "-4" })).toEqual({ status: "active", q: "", page: 1 });
  });
});

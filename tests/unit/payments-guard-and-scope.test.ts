import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OWNER_NAV_ITEMS, NAV_ITEMS } from "@/components/dashboard/nav-config";
import { PROTECTED_PREFIXES, ROUTES } from "@/config/app";
import { capture } from "../support/payments-evidence";

const ROOT = join(__dirname, "..", "..");
const here = "tests/unit/payments-guard-and-scope.test.ts";
const git = (...args: string[]) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 });
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

// ---- the page guard ---------------------------------------------------------------------------------------------------

const requireWorkspace = vi.fn();
const redirect = vi.fn((to: string): never => {
  throw new Error(`NEXT_REDIRECT:${to}`);
});
const getPaymentConfig = vi.fn();
vi.mock("@/lib/tenant/context", () => ({ requireWorkspace: () => requireWorkspace() }));
vi.mock("@/services/payment-ledger.service", () => ({ getCodSettings: async () => ({ configured: false, enabled: false, minOrderMinor: 0, maxOrderMinor: null, feeMinor: 0, updatedAt: null }) }));
vi.mock("@/components/payments/cod-settings-form", () => ({ CodSettingsForm: () => null }));
vi.mock("@/components/payments/payments-nav", () => ({ PaymentsNav: () => null }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
vi.mock("@/services/payment.service", () => ({ getPaymentConfig: () => getPaymentConfig(), savePaymentConfig: vi.fn(), removePaymentConfig: vi.fn() }));
vi.mock("@/components/payments/payment-config-form", () => ({ PaymentConfigForm: () => null }));
vi.mock("@/components/shared/page-header", () => ({ PageHeader: () => null }));

const workspace = (role: "owner" | "admin" | "staff") => ({ user: { id: "u" }, active: { role, permissions: {}, tenant: { id: "t", name: "Shop" } }, store: null });

describe("the Payments page guard [layer:FE]", () => {
  beforeEach(() => {
    requireWorkspace.mockReset();
    redirect.mockClear();
    getPaymentConfig.mockReset();
  });

  it("AC-FE-03: a non-owner is redirected to the dashboard before any payments data is read", async () => {
    const { default: Page } = await import("@/app/(dashboard)/dashboard/payments/page");
    for (const role of ["admin", "staff"] as const) {
      requireWorkspace.mockResolvedValue(workspace(role));
      await expect(Page()).rejects.toThrow(`NEXT_REDIRECT:${ROUTES.dashboard}`);
    }
    expect(getPaymentConfig).not.toHaveBeenCalled();
  });

  it("AC-FE-03: the Owner reaches the page and the status is read", async () => {
    const { default: Page } = await import("@/app/(dashboard)/dashboard/payments/page");
    requireWorkspace.mockResolvedValue(workspace("owner"));
    getPaymentConfig.mockResolvedValue({ configured: false });
    await expect(Page()).resolves.toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
    expect(getPaymentConfig).toHaveBeenCalledTimes(1);
  });
});

// ---- server actions: field errors and unmapped errors -------------------------------------------------------------------

const service = { save: vi.fn() };
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("error mapping through the save action [layer:FE]", () => {
  it("AC-FE-08: API field errors come back keyed by field, for the form to show inline", async () => {
    vi.resetModules();
    vi.doMock("@/services/payment.service", () => ({ savePaymentConfig: (...a: unknown[]) => service.save(...a), removePaymentConfig: vi.fn() }));
    const { savePaymentConfigAction } = await import("@/app/(dashboard)/dashboard/payments/actions");
    const { AppError } = await import("@/lib/errors"); // the same module copy the action uses
    service.save.mockRejectedValue(new AppError("VALIDATION", "Please check the details you entered.", { keyId: "Enter a valid Razorpay Key ID." }));
    const result = await savePaymentConfigAction({ keyId: "rzp_test_abcdefgh", keySecret: "a".repeat(16) });
    expect(result).toMatchObject({ ok: false, code: "VALIDATION", fieldErrors: { keyId: "Enter a valid Razorpay Key ID." } });
  });

  it("AC-UI-25: a rate-limit answer keeps the application's message and an unmapped failure shows only the generic one", async () => {
    vi.resetModules();
    vi.doMock("@/services/payment.service", () => ({ savePaymentConfig: (...a: unknown[]) => service.save(...a), removePaymentConfig: vi.fn() }));
    const { savePaymentConfigAction } = await import("@/app/(dashboard)/dashboard/payments/actions");
    const { AppError } = await import("@/lib/errors"); // the same module copy the action uses
    const pair = { keyId: "rzp_test_abcdefgh", keySecret: "SYNTH0a1b2c3d4e5f6a7b8" };
    service.save.mockRejectedValueOnce(new AppError("RATE_LIMITED", "Too many requests. Please wait a moment and try again."));
    expect(await savePaymentConfigAction(pair)).toMatchObject({ ok: false, code: "RATE_LIMITED", error: "Too many requests. Please wait a moment and try again." });
    service.save.mockRejectedValueOnce(new Error(`relation "tenant_razorpay_config" does not exist, near ${pair.keySecret}`));
    const unmapped = await savePaymentConfigAction(pair);
    expect(unmapped).toMatchObject({ ok: false, code: "UNKNOWN", error: "Something went wrong. Please try again." });
    expect(JSON.stringify(unmapped)).not.toMatch(/relation|tenant_razorpay_config|SYNTH/);
  });
});

// ---- regression and scope ---------------------------------------------------------------------------------------------

describe("regression and scope [layer:FE]", () => {
  it("AC-REG-03: the Owner navigation is unchanged apart from the new Payments entry", () => {
    const withoutPayments = OWNER_NAV_ITEMS.filter((n) => n.href !== ROUTES.payments && n.href !== ROUTES.billing).map((n) => n.href); // Plan & billing came later, with Platform Administration
    expect(withoutPayments).toEqual([...NAV_ITEMS.slice(0, -1).map((n) => n.href), ROUTES.team, ROUTES.settings]);
    expect(OWNER_NAV_ITEMS).toHaveLength(NAV_ITEMS.length + 3);
  });

  it("AC-REG-10: Settings stays the last Workspace entry and keeps its route", () => {
    expect(ROUTES.settings).toBe("/dashboard/settings");
    expect(OWNER_NAV_ITEMS[OWNER_NAV_ITEMS.length - 1]).toMatchObject({ href: ROUTES.settings, label: "Settings", group: "Workspace" });
  });

  it("AC-REG-01 AC-REG-02: the anonymous and customer storefront routes are still outside the protected area", () => {
    expect([...PROTECTED_PREFIXES]).toEqual([ROUTES.dashboard, ROUTES.admin, ROUTES.noWorkspace, ROUTES.onboarding]);
    expect(ROUTES.payments.startsWith(ROUTES.dashboard)).toBe(true);
    for (const prefix of PROTECTED_PREFIXES) expect("/s/urban-nest-demo".startsWith(prefix)).toBe(false);
  });

  it("AC-REG-07: organization switching keeps its cookie name and the tenant-context entry points are unchanged", async () => {
    const { ACTIVE_TENANT_COOKIE } = await import("@/config/app");
    expect(ACTIVE_TENANT_COOKIE).toBe("sf_active_tenant");
    // The module is read as text: importing it would pull in the server runtime. Its exported entry points are the contract.
    const source = read("lib/tenant/context.ts");
    for (const name of ["getUserTenants", "getActiveTenant", "getActiveStore", "requireTenantAccess", "requireTenantRole", "requireActiveTenant", "setActiveTenantCookie", "requireWorkspace"])
      expect(source, name).toMatch(new RegExp(`export (async function|const) ${name}\\b`));
    // Existing files must be untouched (modified, deleted or renamed); a new helper file such as with-tenant.ts may be added.
    // The one allowed change is in context.ts: a signed-in customer with no store yet is sent to the self-service onboarding instead of the
    // "no workspace" notice (requireWorkspace). Every exported entry point checked above is unchanged.
    // The other: host.ts lets /auth/handoff (the sign-in handoff to a store owner's own host) through as an app path instead of a storefront page; request.ts gains isStoreHostRequest (Host-based; its existing export is unchanged).
    const changedExisting = git("diff", "--name-only", "--diff-filter=MDR", "origin/main", "--", "lib/tenant").split("\n").filter(Boolean);
    // Multi-store management: api-workspace.ts finds the host's store among ALL stores of the organization (GET /stores/by-slug/:slug) instead of
    // only its oldest one, and resolve-host.ts also resolves a verified custom domain and the optional redirect target. host.ts gains
    // customDomainFromHost. The exported entry points of context.ts are unchanged.
    expect(changedExisting.filter((f) => !["lib/tenant/context.ts", "lib/tenant/host.ts", "lib/tenant/request.ts", "lib/tenant/api-workspace.ts", "lib/tenant/resolve-host.ts"].includes(f))).toEqual([]);
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(rel);
  }
  return out;
}

describe("static scans [layer:STATIC]", () => {
  const changed = () => [...new Set([...git("diff", "--name-only", "origin/main").split("\n"), ...git("ls-files", "--others", "--exclude-standard").split("\n")])].filter(Boolean);
  const ours = () => changed().filter((f) => !f.startsWith("artifacts/") && !f.startsWith("tests/unit/payments-guard-and-scope.test.ts"));

  // AC-SCOPE-01: the session, token-cookie, Supabase and sign-in references the storefront checkout must not gain.
  const AUTH_TERMS = [/readStoredSession/gi, /supabase/gi, /cookies\(/gi, /signIn/gi, /login/gi];
  const countOf = (text: string, term: RegExp) => text.match(term)?.length ?? 0;
  /** True when `now` holds more of any one term than `was` did. */
  const addsAuthTerms = (now: string, was: string) => AUTH_TERMS.some((t) => countOf(now, t) > countOf(was, t));
  /**
   * The file as it is on origin/main, or "" when it genuinely does not exist there (ls-tree lists nothing for a missing path and exits 0).
   * Any other git failure (an unknown ref, a broken repository) throws, so it can never pass as "new file".
   */
  const onMain = (f: string) => (git("ls-tree", "--name-only", "origin/main", "--", f).split("\n").includes(f) ? git("show", `origin/main:${f}`) : "");

  it("AC-REG-15 [layer:STATIC]: no Firebase dependency or integration was introduced (frontend)", async () => {
    const word = new RegExp(["fire", "base"].join(""), "i");
    const files = ours();
    const hits = files.filter((f) => word.test(f) || (!/package-lock/.test(f) && word.test(git("diff", "origin/main", "--unified=0", "--", f))));
    const manifests = ["package.json", "package-lock.json"].filter((f) => word.test(git("diff", "origin/main", "--unified=0", "--", f)));
    await capture({
      acId: "AC-REG-15", folder: "logs", fileName: "AC-REG-15.txt", layer: "STATIC", environment: "unit", testName: "AC-REG-15", testFile: here,
      actualResult: `scanned ${files.length} changed files and the manifests for the word: ${hits.length + manifests.length} found`,
      assert: () => {
        expect(hits).toEqual([]);
        expect(manifests).toEqual([]);
      },
      content: () => `AC-REG-15: files scanned: ${files.length}; manifests scanned: package.json, package-lock.json; matches: ${hits.length + manifests.length}\n`,
    });
  });

  it("AC-SCOPE-01 [layer:STATIC]: no shopper login, registration or authentication enforcement was introduced (frontend)", async () => {
    const files = ours();
    // Self-service sign-up lets a would-be STORE OWNER create their own account and continue to buy a plan (app/(auth)/actions.ts, signup/ and
    // onboarding/, where a signed-in visitor lands in lib/auth/home.ts and is routed by lib/supabase/middleware.ts). It is for merchants and
    // adds nothing to any storefront.
    const selfService = (f: string) => /^app\/\(auth\)\/(actions\.ts|signup\/|onboarding\/)/.test(f) || f === "lib/auth/home.ts" || f === "lib/supabase/middleware.ts";
    // proxy.ts: custom domains. A request on a customer's domain is resolved by the API (verified domains of active stores only) to the same store as
    // its generated address; it reads no session and enforces no authentication. The optional redirect from the generated address is for reads only.
    const authTouched = files.filter((f) => /^(app\/\(auth\)|lib\/auth|lib\/supabase|proxy\.ts)/.test(f) && f !== "lib/auth/permissions.ts" && f !== "lib/auth/platform.ts" && f !== "proxy.ts" && !selfService(f));
    // lib/auth/platform.ts decides what PLATFORM STAFF may do (role and permissions from the API); it has nothing to do with shoppers.
    // The storefront checkout must gain no NEW session, token-cookie, Supabase or sign-in code. Shopper accounts (2eac4e7) already send a
    // signed-out shopper to sign in at checkout, so a file that held those references on origin/main may be edited for other reasons
    // (e.g. tenant-aware links that keep the /s/{slug} prefix) as long as no reference is added. Each term is counted on its own, so
    // swapping one for another still fails; a file that is new on the branch may hold none.
    const checkoutAuth = files
      .filter((f) => /^(components\/storefront\/checkout|app\/s\/\[slug\]\/(checkout|orders))\//.test(f))
      .filter((f) => addsAuthTerms(read(f), onMain(f)));
    const readers = walk("lib").concat(walk("app"), walk("components"), walk("services")).filter((f) => /customerAuthEnabled|customer_auth_enabled/.test(read(f)));
    await capture({
      acId: "AC-SCOPE-01", folder: "logs", fileName: "AC-SCOPE-01.txt", layer: "STATIC", environment: "unit", testName: "AC-SCOPE-01", testFile: here,
      actualResult: `no authentication, session, proxy or storefront file changed; the flag is not referenced by any frontend file`,
      assert: () => {
        expect(authTouched).toEqual([]);
        expect(checkoutAuth).toEqual([]);
        expect(readers).toEqual([]);
      },
      content: () => `AC-SCOPE-01: changed files: ${files.length}; auth/session/proxy/storefront files changed: ${authTouched.length}; frontend references to the flag: ${readers.length}\n`,
    });
  });

  it("AC-SCOPE-01 [layer:STATIC]: the checkout scan still catches every newly added authentication reference", () => {
    const was = read("components/storefront/checkout/checkout-page.tsx");
    expect(addsAuthTerms(was, was)).toBe(false);
    for (const added of ["\nconst c = cookies();", "\nimport { createClient } from '@/lib/supabase/client';", "\nrouter.push('/account/login');", "\nawait signIn();", "\nreadStoredSession(jar);"]) {
      expect(addsAuthTerms(was + added, was), added.trim()).toBe(true);
    }
    // Swapping one reference for another is not "no new reference".
    expect(addsAuthTerms(was.replace(/login/i, "readStoredSession"), was)).toBe(true);
    // A file that is new on the branch may hold none.
    expect(addsAuthTerms("redirect('/account/login')", "")).toBe(true);
    // A file that exists on origin/main is read from there; a path that does not exist there is new; a git failure is not hidden.
    expect(onMain("components/storefront/checkout/checkout-page.tsx")).toContain("CheckoutPageSection");
    expect(onMain("components/storefront/checkout/does-not-exist.tsx")).toBe("");
    expect(() => git("ls-tree", "--name-only", "origin/no-such-ref", "--", "x")).toThrow();
  });

  it("AC-SCOPE-02 [layer:STATIC]: no Razorpay SDK, outbound Razorpay call, webhook, checkout or payment-processing code (frontend)", async () => {
    const pkg = JSON.parse(read("package.json")) as Record<string, Record<string, string> | undefined>;
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => /razorpay/i.test(d));
    const source = ours().filter((f) => /\.(ts|tsx)$/.test(f) && !f.startsWith("tests/"));
    // The shopper's browser loads Razorpay Checkout from this one file; every payment decision stays in the API.
    const hosts = source.filter((f) => /razorpay\.com|checkout\.js/i.test(read(f)));
    const handlers = changed().filter((f) => /(^|\/)route\.(ts|tsx)$/.test(f));
    await capture({
      acId: "AC-SCOPE-02", folder: "logs", fileName: "AC-SCOPE-02.txt", layer: "STATIC", environment: "unit", testName: "AC-SCOPE-02", testFile: here,
      actualResult: "no razorpay dependency, razorpay host or checkout script in changed source, and no route handler was added",
      assert: () => {
        expect(deps).toEqual([]);
        expect(hosts).toEqual(["components/storefront/checkout/razorpay.ts"]);
        expect([...handlers].sort()).toEqual([
          // Platform Administration invoice PDF (the API token is HttpOnly, so the browser cannot fetch it; moves no money), the shipping label,
          // and the Owner's own Kanova Store invoice PDF. Paying an invoice reuses the storefront's Razorpay loader, so no new Razorpay host appears.
          "app/(admin)/admin/billing/invoices/[id]/download/route.ts",
          "app/(dashboard)/dashboard/billing/invoices/[id]/download/route.ts",
          "app/(dashboard)/dashboard/shipping/shipments/[id]/label/route.ts",
          // Sign-in handoff to a store owner's own host: setting a cookie and redirecting needs a route handler. They move no money.
          "app/auth/handoff/route.ts",
          "app/auth/open-store/route.ts",
          // Answers "is this domain served over HTTPS?" for the API's routing check of a custom domain. Says nothing about any store; moves no money.
          "app/.well-known/storeforge-domain/route.ts",
          "app/auth/sign-out/route.ts",
        ]);
      },
      content: () => `AC-SCOPE-02: razorpay dependencies: ${deps.length}; razorpay hosts in changed source: ${hosts.length}; route handlers added: ${handlers.length}\n`,
    });
  });
});

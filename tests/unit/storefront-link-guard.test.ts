import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Keeps every storefront link going through the store's base path. A store can be opened on its own address (links at the root)
 * or on the platform's shared /s/{slug} address (links under /s/{slug}); a raw `next/link`, a root path pushed to the router, a
 * server redirect or a plain <a>/<form> with a literal root path would leave the store on the shared address.
 */

const ROOT = path.resolve(import.meta.dirname, "../..");
const files = (dir: string): string[] =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) return files(rel);
    return /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
  });

const STOREFRONT = [...files("components/storefront"), ...files("app/s")];
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");

/**
 * The only files allowed to import `next/link` directly: the wrapper itself, and the owner's sign-in/dashboard links, which
 * deliberately leave the storefront for the platform's /login and /dashboard.
 */
const RAW_LINK_ALLOWED = ["components/storefront/store-link.tsx", "components/storefront/store-auth-actions.tsx"];

describe("storefront links go through StoreLink", () => {
  it("finds the storefront sources", () => {
    expect(STOREFRONT.length).toBeGreaterThan(100);
    expect(STOREFRONT).toContain("components/storefront/store-link.tsx");
  });

  it("no storefront file imports next/link except the approved ones", () => {
    const offenders = STOREFRONT.filter((f) => !RAW_LINK_ALLOWED.includes(f) && /from\s+["']next\/link["']/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

/** A literal root path as the first argument: "/x", '/x' or `/x...`, but not "//host". */
const ROOT_LITERAL = String.raw`\s*["'\x60]\/(?![\/\\])`;
const CHECKS: [string, RegExp][] = [
  ["router.push/replace with a literal root path", new RegExp(String.raw`router\.(push|replace)\(${ROOT_LITERAL}`)],
  ["redirect() with a literal root path", new RegExp(String.raw`\b(redirect|permanentRedirect)\(${ROOT_LITERAL}`)],
  ["<a href> with a literal root path", new RegExp(String.raw`<a\b[^>]*\shref=\{?${ROOT_LITERAL}`)],
  ["<form action> with a literal root path", new RegExp(String.raw`<form\b[^>]*\saction=\{?${ROOT_LITERAL}`)],
  ["window.location with a literal root path", new RegExp(String.raw`location\.(assign|replace)\(${ROOT_LITERAL}|location\.href\s*=${ROOT_LITERAL}`)],
];

describe("no unprefixed root-relative navigation in storefront code", () => {
  it.each(CHECKS)("%s", (_label, pattern) => {
    const offenders = STOREFRONT.flatMap((f) =>
      read(f)
        .split(/\r?\n/)
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => pattern.test(line))
        .map(({ line, i }) => `${f}:${i + 1}: ${line.trim()}`),
    );
    expect(offenders).toEqual([]);
  });

  it("the patterns catch what they should and leave wrapped calls alone", () => {
    const [push, redirect, anchor, form, location] = CHECKS.map(([, p]) => p);
    expect(push.test('router.push("/cart")')).toBe(true);
    expect(push.test("router.replace(`/orders/${n}`)")).toBe(true);
    expect(push.test('router.push(href("/cart"))')).toBe(false);
    expect(push.test('router.push("//evil")')).toBe(false);
    expect(redirect.test('redirect("/account/login")')).toBe(true);
    expect(redirect.test("redirect(withStoreBase(`/a`, base))")).toBe(false);
    expect(anchor.test('<a href="/products">')).toBe(true);
    expect(anchor.test('<a href="#buy">')).toBe(false);
    expect(anchor.test("<a href={storeHref(href)}>")).toBe(false);
    expect(form.test('<form action="/search">')).toBe(true);
    expect(form.test("<form action={action}>")).toBe(false);
    expect(location.test('window.location.assign("/cart")')).toBe(true);
  });
});

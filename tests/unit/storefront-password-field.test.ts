import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/app/s/[slug]/account/actions", () => ({ changePasswordAction: vi.fn(), getProfileAction: vi.fn(), loginCustomerAction: vi.fn(), logoutCustomerAction: vi.fn(), registerCustomerAction: vi.fn(), updateProfileAction: vi.fn() }));

import { AccountSection } from "@/components/storefront/account/account-section";
import { PasswordField } from "@/components/storefront/account/password-field";

/** The shopper's password fields: hidden at first, with a button that never submits the form. Toggling needs a browser. */

const render = (view: string) =>
  renderToStaticMarkup(createElement(AccountSection, { node: { type: "account", settings: {} }, context: { store: { name: "Acme", slug: "acme" }, resource: { view }, mode: "public" } } as never));
const inputs = (html: string) => (html.match(/<input [^>]*>/g) ?? []).filter((i) => i.includes('type="password"'));

describe("PasswordField", () => {
  const html = renderToStaticMarkup(createElement(PasswordField, { id: "p", autoComplete: "current-password", "aria-invalid": true, value: "", onChange: () => {} }));

  it("starts hidden and keeps what the form gave it", () => {
    expect(html).toContain('type="password"');
    expect(html).toContain('id="p"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('aria-invalid="true"');
  });

  it("has a labelled button that is not a submit button, with room to tap", () => {
    expect(html).toContain('<button type="button"');
    expect(html).toContain('aria-label="Show password"');
    expect(html).toContain('aria-controls="p"');
    expect(html).toContain("min-h-11 w-12");
    expect(html).toContain("lucide-eye");
    expect(readFileSync("components/storefront/account/password-field.tsx", "utf8")).toContain('visible ? "Hide password" : "Show password"');
  });
});

describe("account pages", () => {
  it("sign in has one such field, for the current password", () => {
    const html = render("login");
    expect(inputs(html)).toHaveLength(1);
    expect(html.match(/aria-label="Show password"/g)).toHaveLength(1);
    expect(inputs(html)[0]).toContain('autoComplete="current-password"');
    expect(html.match(/type="submit"/g)).toHaveLength(1);
  });

  it("registration has two, for a new password", () => {
    const html = render("register");
    expect(inputs(html)).toHaveLength(2);
    expect(html.match(/aria-label="Show password"/g)).toHaveLength(2);
    for (const input of inputs(html)) expect(input).toContain('autoComplete="new-password"');
  });

  it("no account form draws a bare password input, so change password has the control too", () => {
    const source = readFileSync("components/storefront/account/account-section.tsx", "utf8");
    expect(source).not.toContain('type="password"');
    for (const id of ["ac-password", "ac-confirm", "pw-current", "pw-new", "pw-confirm"]) expect(source).toContain(`<PasswordField id="${id}"`);
  });
});

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string }) => h("img", { src: p.src, alt: p.alt }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

import { TemplateRenderer } from "@/components/storefront/engine/renderer";
import { checkoutDocument } from "@/lib/storefront/documents";
import { isAcceptedWhatsappNumber, WHATSAPP_MISSING_ERROR, WHATSAPP_NUMBER_ERROR, whatsappDigits, whatsappHref, whatsappPublishProblem, whatsappUrl } from "@/lib/storefront/whatsapp";
import type { TemplateDocument } from "@/lib/templates/document";
import { themeSettingsSchema } from "@/lib/templates/engine/root-schema";
import { LOOK_IDS } from "@/lib/templates/looks";

/** The storefront WhatsApp button: number rules, the chat link, and where the button is and is not drawn. */

describe("WhatsApp numbers", () => {
  it("strips spaces, hyphens, dots and brackets", () => {
    for (const value of ["+919876543210", "+91 98765 43210", "+91-98765-43210", "+91.98765.43210", "+91 (987) 654-3210", "+91 [98765] 43210", " +91 98765 43210 "]) {
      expect(whatsappDigits(value)).toBe("919876543210");
    }
  });

  it("accepts 8 to 15 digits after the plus", () => {
    expect(whatsappDigits("+12345678")).toBe("12345678");
    expect(whatsappDigits("+123456789012345")).toBe("123456789012345");
    expect(whatsappDigits("+1234567")).toBeNull();
    expect(whatsappDigits("+1234567890123456")).toBeNull();
  });

  it("rejects a missing plus, a leading zero, (0), letters and other values", () => {
    for (const value of ["919876543210", "0919876543210", "+0919876543210", "+44 (0)20 7946 0958", "+44 ( 0 ) 20 7946 0958", "+91 98765 4321O", "++919876543210", "+91/9876543210", "", "+", null, undefined, 919876543210]) {
      expect(whatsappDigits(value)).toBeNull();
    }
  });

  it("accepts an empty value while the merchant is still setting up", () => {
    expect(isAcceptedWhatsappNumber("")).toBe(true);
    expect(isAcceptedWhatsappNumber("   ")).toBe(true);
    expect(isAcceptedWhatsappNumber("+91")).toBe(false);
  });
});

describe("WhatsApp links", () => {
  it("encodes the message", () => {
    expect(whatsappUrl("919876543210", "Hi & hello?\nPrice #1 = 100% 😀")).toBe(`https://wa.me/919876543210?text=${encodeURIComponent("Hi & hello?\nPrice #1 = 100% 😀")}`);
  });

  it("has no text parameter without a message, and survives half an emoji", () => {
    expect(whatsappUrl("919876543210", "   ")).toBe("https://wa.me/919876543210");
    expect(whatsappUrl("919876543210", "Hi \ud83d")).toBe("https://wa.me/919876543210?text=Hi");
  });

  const theme = (brand: Record<string, unknown>) => ({ settings: { brand } });
  const on = { whatsappEnabled: true, whatsappNumber: "+91 98765 43210", whatsappMessage: "Hello" };

  it("exists only when switched on with a usable number", () => {
    expect(whatsappHref(theme(on))).toBe("https://wa.me/919876543210?text=Hello");
    for (const brand of [{ ...on, whatsappEnabled: false }, { ...on, whatsappEnabled: "true" }, { ...on, whatsappNumber: "" }, { ...on, whatsappNumber: "12" }, { whatsappNumber: on.whatsappNumber }, {}]) {
      expect(whatsappHref(theme(brand))).toBeNull();
    }
    for (const value of [null, undefined, {}, { settings: null }]) expect(whatsappHref(value)).toBeNull();
  });

  it("cuts an over-long stored message to 300 characters", () => {
    const href = whatsappHref(theme({ ...on, whatsappMessage: "a".repeat(400) }))!;
    expect(new URL(href).searchParams.get("text")).toHaveLength(300);
  });
});

describe("the button on the storefront", () => {
  const store = { name: "Shop", slug: "shop", description: null, logo_path: null, currency: "INR", products: [] };
  const empty: TemplateDocument = { schemaVersion: 1, layout: "classic", sections: {}, order: [] };
  const theme = (look: string, extra: Record<string, unknown> = {}) => ({ settings: { brand: { look, whatsappEnabled: true, whatsappNumber: "+919876543210", ...extra }, colors: { primary: "#112233" } } });
  const render = (doc: TemplateDocument, settings: unknown) =>
    renderToStaticMarkup(createElement(TemplateRenderer, { document: doc, context: { store, theme: settings as Record<string, unknown> }, mode: "public" }));

  it.each(LOOK_IDS)("is drawn in the %s look, as an accessible link opening a new tab", (look) => {
    const html = render(empty, theme(look));
    const link = html.match(/<a [^>]*class="sf-whatsapp"[^>]*>|<a [^>]*href="https:\/\/wa\.me[^>]*>/)?.[0] ?? "";
    expect(link).toContain('href="https://wa.me/919876543210"');
    expect(link).toContain('target="_blank"');
    expect(link).toContain('rel="noopener noreferrer"');
    expect(link).toContain('aria-label="Chat with us on WhatsApp (opens in a new tab)"');
  });

  it("is not drawn when disabled, invalid or unconfigured", () => {
    for (const settings of [theme("standard", { whatsappEnabled: false }), theme("standard", { whatsappNumber: "123" }), { settings: { colors: { primary: "#112233" } } }, null]) {
      expect(render(empty, settings)).not.toContain("wa.me");
    }
  });

  it.each(LOOK_IDS)("is not drawn on checkout in the %s look", (look) => {
    expect(render(checkoutDocument(), theme(look))).not.toContain("wa.me");
  });
});

describe("where the button sits", () => {
  const css = readFileSync("app/globals.css", "utf8").replaceAll("\r\n", "\n");
  const read = (file: string) => readFileSync(file, "utf8");

  it("sits under drawers and overlays and respects the safe area", () => {
    const rule = css.slice(css.indexOf(".sf-whatsapp {"), css.indexOf("}", css.indexOf(".sf-whatsapp {")));
    expect(rule).toContain("z-index: 40;");
    expect(rule).toContain("env(safe-area-inset-bottom)");
    expect(rule).toContain("env(safe-area-inset-right)");
  });

  it("steps aside for the cookie question and rises above the Market and Sport bars", () => {
    expect(css).toMatch(/body:has\(\[data-consent-question\]\) \.sf-whatsapp,\s*body:has\(\[data-sf-overlay\]\) \.sf-whatsapp \{\s*display: none;/);
    expect(css).toContain("body:has([data-sf-bottom-nav]) .sf-whatsapp");
    expect(css).toContain("body:has([data-sf-buy-bar]) .sf-whatsapp");
    // The hooks the rules look for are on the elements themselves.
    expect(read("components/storefront/tracking/consent-banner.tsx")).toContain("<section data-consent-question");
    expect(read("components/storefront/engine/looks/market/header.tsx")).toContain("<nav data-sf-bottom-nav");
    expect(read("components/storefront/engine/looks/sport/main-product.tsx")).toContain("<div data-sf-buy-bar");
    expect(read("components/storefront/cart/cart-page.tsx")).toContain("<div data-sf-buy-bar");
  });
});

describe("publishing with the WhatsApp button", () => {
  const theme = (brand: Record<string, unknown>) => ({ schemaVersion: 1, settings: { brand } });

  it("allows a button that is off, with or without a number", () => {
    for (const brand of [{}, { whatsappEnabled: false }, { whatsappEnabled: false, whatsappNumber: "" }]) expect(whatsappPublishProblem(theme(brand))).toBeNull();
  });

  it("blocks a button that is on with no number", () => {
    for (const whatsappNumber of [undefined, "", "   "]) expect(whatsappPublishProblem(theme({ whatsappEnabled: true, whatsappNumber }))).toBe(WHATSAPP_MISSING_ERROR);
    expect(WHATSAPP_MISSING_ERROR).toBe("Add a WhatsApp number, or switch the WhatsApp button off.");
  });

  it("blocks a number that cannot be dialled, and allows a good one", () => {
    expect(whatsappPublishProblem(theme({ whatsappEnabled: true, whatsappNumber: "98765" }))).toBe(WHATSAPP_NUMBER_ERROR);
    expect(whatsappPublishProblem(theme({ whatsappEnabled: true, whatsappNumber: "+91 98765 43210" }))).toBeNull();
  });

  it("lets a draft that is on with no number be saved: the rule is not part of the document schema", () => {
    expect(themeSettingsSchema.safeParse(theme({ whatsappEnabled: true, whatsappNumber: "" })).success).toBe(true);
    expect(themeSettingsSchema.safeParse(theme({ whatsappEnabled: true })).success).toBe(true);
  });

  it("is checked on the latest theme document after saving and before anything is published", () => {
    const shell = readFileSync("components/themes/editor/editor-shell.tsx", "utf8");
    const publish = shell.slice(shell.indexOf("const publishAll = async"), shell.indexOf("publish.mutateAsync(undefined)"));
    expect(publish).toContain("whatsappPublishProblem(stateRef.current.docs[themeId].document)");
    expect(publish.indexOf("flusher.settle(allSaved)")).toBeLessThan(publish.indexOf("whatsappPublishProblem("));
    // Not a local problem, which would stop autosave and restore.
    expect(shell.slice(shell.indexOf("const localProblems = useMemo"), shell.indexOf("const presLocalProblems"))).not.toContain("whatsapp");
  });
});

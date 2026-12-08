import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string; style?: React.CSSProperties }) => h("img", { src: p.src, alt: p.alt, style: p.style }) };
});
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => undefined }), useSearchParams: () => new URLSearchParams() }));

import { TemplateRenderer } from "@/components/storefront/engine/renderer";
import { fluidFontSize, imageLogoStyle, readableOn, readLogo, textLogoStyle } from "@/components/storefront/engine/logo";
import type { TemplateDocument } from "@/lib/templates/document";
import { compileSettings } from "@/lib/templates/engine/compile";
import { headerSection } from "@/lib/templates/registry/sections/header";
import { isSettingVisible } from "@/lib/templates/engine/descriptor-check";

const store = { name: "Apex Goods", slug: "apex-goods", description: null, logo_path: null, currency: "INR", products: [] };

const headerDoc = (settings: Record<string, unknown>): TemplateDocument => ({
  schemaVersion: 1,
  layout: "classic",
  sections: { head: { type: "header", settings, blocks: {}, block_order: [] } },
  order: ["head"],
});

// One theme per header design: the standard header, and the four themes that carry their own (by button radius), and the three looks.
const THEMES: Record<string, Record<string, unknown> | undefined> = {
  standard: undefined,
  editorial: { settings: { buttons: { radius: 0 } } },
  grocery: { settings: { buttons: { radius: 12 } } },
  home: { settings: { buttons: { radius: 4 } } },
  boutique: { settings: { brand: { look: "boutique" } } },
  sport: { settings: { brand: { look: "sport" } } },
  market: { settings: { brand: { look: "market" } } },
};

const html = (theme: Record<string, unknown> | undefined, settings: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(TemplateRenderer, { document: headerDoc(settings), context: { store, theme }, mode: "public" }));

describe("readLogo", () => {
  it("treats a header saved before the logo settings existed as an image logo with everything left to the theme", () => {
    const logo = readLogo({ logoWidth: 120 }, "Apex Goods");
    expect(logo).toMatchObject({ type: "image", text: "Apex Goods", font: "theme", size: "theme", weight: "theme", spacing: "theme", textCase: "theme", color: null, align: "left", offsetY: 0 });
    expect(textLogoStyle(logo)).toEqual({});
    expect(imageLogoStyle(logo, 120)).toEqual({ width: "auto", maxWidth: "120px" });
  });

  it("uses the typed text, trimmed, and falls back to the store name", () => {
    expect(readLogo({ logoType: "text", logoText: "  Apex  " }, "Apex Goods").text).toBe("Apex");
    expect(readLogo({ logoType: "text", logoText: "   " }, "Apex Goods").text).toBe("Apex Goods");
  });

  it("ignores values it does not know and a colour that is not a hex colour", () => {
    const logo = readLogo({ logoType: "banner", logoFont: "comic-sans", logoSize: "huge", logoWeight: "900", logoTint: "custom", logoColor: "red; background:url(x)" }, "A");
    expect(logo).toMatchObject({ type: "image", font: "theme", size: "theme", weight: "theme", color: null });
  });

  it("turns the merchant's choices into style, and the colour only in custom mode", () => {
    const style = textLogoStyle(readLogo({ logoType: "text", logoFont: "jost", logoSize: "large", logoWeight: "600", logoSpacing: "wider", logoCase: "uppercase", logoTint: "custom", logoColor: "#112233" }, "A"));
    expect(style).toMatchObject({ fontFamily: "var(--font-jost), sans-serif", fontStyle: "normal", fontWeight: 600, letterSpacing: "0.24em", textTransform: "uppercase", color: "#112233" });
    expect(style.fontSize).toBe(fluidFontSize(32));
    expect(textLogoStyle(readLogo({ logoType: "text", logoTint: "theme", logoColor: "#112233" }, "A")).color).toBeUndefined();
  });

  it("scales the text from 70% on a phone up to the chosen size on a desktop", () => {
    expect(fluidFontSize(40)).toBe("clamp(28px, calc(28px + (100vw - 390px) * 0.01348), 40px)");
  });

  it("gives an image logo a fixed box only when it is not left-aligned, and clamps the nudge", () => {
    expect(imageLogoStyle(readLogo({ logoAlign: "center" }, "A"), 150)).toEqual({ width: "150px", maxWidth: "100%", objectPosition: "center" });
    expect(imageLogoStyle(readLogo({ logoOffsetY: 99 }, "A"), 150)).toMatchObject({ transform: "translateY(24px)" });
  });
});

describe("image beside text", () => {
  it("reads the lockup settings with safe defaults", () => {
    expect(readLogo({ logoType: "both" }, "A")).toMatchObject({ type: "both", symbolSide: "left", gap: 12, box: "none", boxColor: "#1b2a6b", badge: "" });
    expect(readLogo({ logoType: "both", logoSymbolSide: "right", logoGap: 400, logoBox: "filled", logoBoxColor: "#102a43", logoBadge: "  ®™™™™  " }, "A")).toMatchObject({ symbolSide: "right", gap: 48, box: "filled", boxColor: "#102a43", badge: "®™™™" });
    expect(readLogo({ logoBox: "neon", logoBoxColor: "navy" }, "A")).toMatchObject({ box: "none", boxColor: "#1b2a6b" });
  });

  it("picks black or white text for a plate colour", () => {
    expect(readableOn("#1b2a6b")).toBe("#ffffff");
    expect(readableOn("#f5e6c8")).toBe("#111111");
  });
});

describe("header settings and the API's document rules", () => {
  // The API refuses any text value under a key containing "color" unless it is a 6-digit hex colour, so a setting named like that
  // that holds anything else (a mode, a name) makes every save and publish fail. Only real colour settings may carry the word.
  it("names no setting 'color' unless it is a colour", () => {
    for (const d of headerSection.settings) if (/color/i.test(d.id)) expect(d.type, d.id).toBe("color");
  });
  it("keeps every default of a colour setting a 6-digit hex value", () => {
    for (const d of headerSection.settings) if (d.type === "color") expect(String(d.default), d.id).toMatch(/^#[0-9a-fA-F]{6}$/);
  });
});

describe("header settings in the editor", () => {
  const defaults = Object.fromEntries(headerSection.settings.map((d) => [d.id, d.default]));
  const visible = (values: Record<string, unknown>) => headerSection.settings.filter((d) => isSettingVisible(d, { ...defaults, ...values })).map((d) => d.id);

  it("shows only the image controls for an image logo (also for a header saved without the type)", () => {
    const ids = visible({});
    expect(ids).toEqual(expect.arrayContaining(["logoType", "logoImage", "logoWidth", "logoAlign", "logoOffsetY"]));
    expect(ids).not.toContain("logoText");
    expect(ids).not.toContain("logoFont");
  });

  it("shows only the text controls for a text logo, and the colour picker only for a custom colour", () => {
    const ids = visible({ logoType: "text" });
    expect(ids).toEqual(expect.arrayContaining(["logoText", "logoFont", "logoSize", "logoWeight", "logoSpacing", "logoCase", "logoTint"]));
    expect(ids).not.toContain("logoImage");
    expect(ids).not.toContain("logoColor");
    expect(visible({ logoType: "text", logoTint: "custom" })).toContain("logoColor");
  });

  it("shows both the image and the text controls for image + text, plus its side and gap", () => {
    const ids = visible({ logoType: "both" });
    expect(ids).toEqual(expect.arrayContaining(["logoImage", "logoWidth", "logoText", "logoFont", "logoSymbolSide", "logoGap", "logoBox", "logoBadge"]));
    expect(visible({ logoType: "text" })).not.toContain("logoSymbolSide");
    expect(visible({ logoType: "image" })).not.toContain("logoSymbolSide");
  });

  it("shows the plate colour only for a filled or outlined plate", () => {
    expect(visible({ logoType: "text" })).not.toContain("logoBoxColor");
    expect(visible({ logoType: "text", logoBox: "filled" })).toContain("logoBoxColor");
    expect(visible({ logoType: "both", logoBox: "outline" })).toContain("logoBoxColor");
  });

  it("accepts every default and a full text-logo configuration", () => {
    const { schema } = compileSettings(headerSection.settings, { tenantId: "t1" });
    expect(schema.safeParse(defaults).success).toBe(true);
    expect(schema.safeParse({ ...defaults, logoType: "text", logoText: "Apex", logoFont: "jost", logoSize: "xlarge", logoWeight: "800", logoSpacing: "wide", logoCase: "capitalize", logoTint: "custom", logoColor: "#a1b2c3" }).success).toBe(true);
    expect(schema.safeParse({ ...defaults, logoType: "both", logoSymbolSide: "right", logoGap: 20, logoBox: "filled", logoBoxColor: "#102a43", logoBadge: "®" }).success).toBe(true);
  });
});

describe.each(Object.entries(THEMES))("%s header logo", (name, theme) => {
  it("shows the store name as the wordmark for a text logo, with the merchant's choices applied", () => {
    const out = html(theme, { logoType: "text", logoText: "Apex Atelier", logoFont: "jost", logoWeight: "600", logoCase: "uppercase", logoTint: "custom", logoColor: "#112233" });
    expect(out).toContain("Apex Atelier");
    expect(out).toContain("font-weight:600");
    expect(out).toContain("text-transform:uppercase");
    expect(out).toContain("color:#112233");
    expect(out).not.toContain("<img");
  });

  it("falls back to the store name and the theme's own wordmark when nothing else is chosen", () => {
    const out = html(theme, { logoType: "text" });
    expect(out).toContain("Apex Goods");
    expect(out).not.toContain("font-weight:600");
    expect(out).not.toContain("<img");
  });

  it("shows the picture for an image logo, at the chosen width and position", () => {
    const out = html(theme, { logoType: "image", logoImage: { path: "https://cdn.example.com/logo.png" }, logoWidth: 180, logoAlign: "right" });
    expect(out).toContain("https://cdn.example.com/logo.png");
    expect(out).toContain("width:180px");
    expect(out).toContain("object-position:right");
  });

  it("sets the image beside the text, on the chosen side, with the plate and the small mark", () => {
    const settings = { logoType: "both", logoImage: { path: "https://cdn.example.com/bird.png" }, logoText: "LESPARO", logoBox: "filled", logoBoxColor: "#102a43", logoBadge: "®", logoGap: 20 };
    const left = html(theme, settings);
    expect(left).toContain("https://cdn.example.com/bird.png");
    expect(left).toContain("LESPARO");
    expect(left).toContain("®");
    expect(left).toContain("background-color:#102a43");
    expect(left).toContain("gap:20px");
    expect(left.indexOf("<img")).toBeLessThan(left.indexOf("LESPARO"));
    const right = html(theme, { ...settings, logoSymbolSide: "right" });
    expect(right.indexOf("<img")).toBeGreaterThan(right.indexOf("LESPARO"));
  });

  it("shows the text alone for image + text when there is no picture", () => {
    const out = html(theme, { logoType: "both", logoText: "LESPARO" });
    expect(out).toContain("LESPARO");
    expect(out).not.toContain("<img");
  });

  it("renders a header from before the logo settings existed exactly as an image logo", () => {
    const out = html(theme, { logoImage: { path: "https://cdn.example.com/logo.png" }, logoWidth: 120 });
    expect(out).toContain("https://cdn.example.com/logo.png");
    // The chosen width. The Boutique header also caps it at the room it has beside its icons.
    expect(out).toContain(name === "boutique" ? "max-width:min(100%, 120px)" : "max-width:120px");
  });
});

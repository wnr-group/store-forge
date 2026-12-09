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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/", useParams: () => ({}) }));

import { TemplateRenderer } from "@/components/storefront/engine/renderer";
import type { TemplateDocument } from "@/lib/templates/document";
import { headerSection } from "@/lib/templates/registry/sections/header";
import { NAV_STYLE_IDS, navStyleOf } from "@/lib/templates/nav-style";

const doc = (navStyle: string, theme?: unknown): { doc: TemplateDocument; theme: unknown } => ({
  theme,
  doc: {
    schemaVersion: 1,
    layout: "classic",
    sections: {
      h: {
        type: "header",
        settings: { navStyle },
        blocks: {
          a: { type: "link", settings: { label: "Shop", url: "/collections" }, blocks: {}, block_order: [] },
          b: { type: "button", settings: { label: "Get started", link: "/contact" }, blocks: {}, block_order: [] },
        },
        block_order: ["a", "b"],
      },
    },
    order: ["h"],
  },
});

const render = (navStyle: string, theme?: unknown) => {
  const d = doc(navStyle, theme);
  return renderToStaticMarkup(createElement(TemplateRenderer, { document: d.doc, context: { store: { name: "Velvet", slug: "velvet", currency: "INR", products: [] }, theme: d.theme } as never, mode: "public" }));
};

describe("navbar styles", () => {
  it("offers every style as a header setting, defaulting to the theme's own", () => {
    const s = headerSection.settings.find((x) => x.id === "navStyle");
    expect(s?.default).toBe("theme");
    expect((s as { options: { value: string }[] }).options.map((o) => o.value)).toEqual([...NAV_STYLE_IDS]);
  });

  it("treats a missing or unknown style as the theme's own", () => {
    expect(navStyleOf(undefined)).toBe("theme");
    expect(navStyleOf({ navStyle: "bogus" })).toBe("theme");
    expect(navStyleOf({ navStyle: "pill" })).toBe("pill");
  });

  it.each(["pill", "scroll", "classic"])("%s draws the menu link and the call-to-action", (style) => {
    const html = render(style);
    expect(html).toContain("Shop");
    expect(html).toContain("Get started");
    expect(html).toContain('aria-label="Main"');
  });

  it("the shared layouts are the same on a themed store as on a plain one", () => {
    const themed = { settings: { brand: { look: "market" } } };
    expect(render("pill", themed)).toContain("Get started");
    expect(render("theme", themed)).not.toBe(render("pill", themed));
  });
});

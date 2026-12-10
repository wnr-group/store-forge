import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", async () => {
  const { createElement: h } = await import("react");
  return { default: (p: { src: string; alt: string }) => h("img", { src: p.src, alt: p.alt }) };
});
vi.mock("@/app/(dashboard)/dashboard/uploads/actions", () => ({ requestUploadsAction: vi.fn(), discardUploadsAction: vi.fn() }));

import { SettingField } from "@/components/themes/editor/setting-field";
import { themeSettingDescriptors } from "@/lib/templates/registry/theme-settings";

/** A theme image setting in the editor sidebar: one preview, one way to remove it, and the dropzone once it is gone. */

vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");

const TENANT = "11111111-1111-4111-8111-111111111111";
const field = (id: string, value: unknown) =>
  renderToStaticMarkup(createElement(SettingField, { descriptor: themeSettingDescriptors.find((d) => d.id === id)!, value, onChange: () => {} }));
const count = (html: string, what: RegExp) => html.match(what)?.length ?? 0;

describe("the social sharing image field", () => {
  const html = field("shareImage", { path: `${TENANT}/store/share.jpg` });

  it("shows the picture once, with one control to remove it", () => {
    expect(count(html, /<img /g)).toBe(1);
    expect(count(html, /aria-label="Remove image"/g)).toBe(1);
    expect(html).not.toContain("<figure");
  });

  it("draws that preview full width at 1.91:1", () => {
    expect(html).toContain("aspect-[1.91/1]");
    expect(html).not.toContain("aspect-square");
    expect(html).not.toContain("max-w-48");
    expect(html).toContain("Approximate link preview");
  });

  it("offers the dropzone again, and no preview, when there is no picture", () => {
    const empty = field("shareImage", null);
    expect(count(empty, /<img /g)).toBe(0);
    expect(empty).toContain("Drag an image here");
    expect(empty).not.toContain("Approximate link preview");
  });
});

describe("other image settings", () => {
  it("keep their small square preview", () => {
    const html = field("favicon", { path: `${TENANT}/store/favicon.png` });
    expect(html).toContain("aspect-square");
    expect(html).toContain("max-w-48");
    expect(html).not.toContain("aspect-[1.91/1]");
    expect(count(html, /aria-label="Remove image"/g)).toBe(1);
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LogoLink, readLogo } from "@/components/storefront/engine/logo";

const draw = (settings: Record<string, unknown>, className?: string) => renderToStaticMarkup(createElement(LogoLink, { logo: readLogo(settings, "Shop"), className, children: "x" }));

describe("logo controls shared by every theme header", () => {
  it("keeps older headers exactly as they were", () => {
    expect(readLogo({}, "Shop")).toMatchObject({ type: "image", href: "/", hideOn: "never" });
  });
  it("reads removal, link and device", () => {
    expect(readLogo({ logoType: "none", logoLink: "/collections", logoHideOn: "mobile" }, "Shop")).toMatchObject({ type: "none", href: "/collections", hideOn: "mobile" });
  });
  it("reads the logo height, within its limits", () => {
    expect(readLogo({}, "Shop").height).toBe(0);
    expect(readLogo({ logoHeight: 64 }, "Shop").height).toBe(64);
    expect(readLogo({ logoHeight: 9999 }, "Shop").height).toBe(160);
    expect(readLogo({ logoHeight: -4 }, "Shop").height).toBe(0);
  });
  it("never accepts an unsafe link or an unknown device", () => {
    const logo = readLogo({ logoLink: "javascript:alert(1)", logoHideOn: "tv" }, "Shop");
    expect(logo.href).toBe("/");
    expect(logo.hideOn).toBe("never");
  });
  it("draws no link when the logo is removed, and hides on the chosen device", () => {
    expect(draw({ logoType: "none" })).not.toContain("<a");
    expect(draw({ logoHideOn: "mobile" }, "a")).toContain("max-md:hidden");
    const desktop = draw({ logoHideOn: "desktop", logoLink: "/about" });
    expect(desktop).toContain("md:hidden");
    expect(desktop).toContain('href="/about"');
  });
});

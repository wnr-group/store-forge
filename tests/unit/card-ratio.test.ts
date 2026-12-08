import { describe, expect, it } from "vitest";
import { cardRatioCss, gridColumnsCss } from "@/lib/templates/engine/theme-style";

const theme = (layout: Record<string, unknown>) => ({ settings: { layout } });

describe("product picture shape", () => {
  it("writes nothing unless a shape was chosen", () => {
    expect(cardRatioCss(null)).toBe("");
    expect(cardRatioCss(theme({}))).toBe("");
    expect(cardRatioCss(theme({ cardImageRatio: "theme" }))).toBe("");
  });
  it("writes one rule for every theme's cards", () => {
    expect(cardRatioCss(theme({ cardImageRatio: "square" }))).toBe('[data-sf-card] [class*="aspect-"]{aspect-ratio:1 / 1!important}');
    expect(cardRatioCss(theme({ cardImageRatio: "landscape" }))).toContain("4 / 3");
  });
  it("never writes a value that is not in the list", () => {
    expect(cardRatioCss(theme({ cardImageRatio: "1/1;} body{display:none" }))).toBe("");
  });
});

describe("product columns per device", () => {
  it("writes nothing unless a number was chosen", () => {
    expect(gridColumnsCss(theme({}))).toBe("");
    expect(gridColumnsCss(theme({ gridColumnsMobile: "theme" }))).toBe("");
  });
  it("writes one rule per device for every look's product lists", () => {
    const css = gridColumnsCss(theme({ gridColumnsMobile: "1", gridColumnsTablet: "3" }));
    expect(css).toContain("@media (max-width:767px){ul:has([data-sf-card])");
    expect(css).toContain("repeat(1,minmax(0,1fr))");
    expect(css).toContain("(min-width:768px) and (max-width:1279px)");
    expect(css).toContain("repeat(3,minmax(0,1fr))");
  });
  it("never writes a number outside the lists", () => {
    expect(gridColumnsCss(theme({ gridColumnsMobile: "9", gridColumnsTablet: "1);}body{x:y" }))).toBe("");
  });
});

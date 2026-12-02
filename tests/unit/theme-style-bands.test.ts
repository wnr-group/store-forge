import { describe, expect, it } from "vitest";
import { contrastRatio, inverseOf, secondaryInkOf, themeToStyle } from "../../lib/templates/engine/theme-style";

const settings = (colors: Record<string, string>) => ({ settings: { colors } });

/** The Stride theme as shipped: the sport look has always drawn it with these colours. */
const STRIDE = { primary: "#0d1033", secondary: "#272f86", background: "#ffffff", text: "#0d1033", accent: "#fbc826", muted: "#5d627d", border: "#e3e5ef" };

describe("sport look derived colours keep a working palette exactly as it was", () => {
  it("a dark primary stays the dark band, the secondary stays the text colour, the primary stays the text on the accent", () => {
    const style = themeToStyle(settings(STRIDE));
    expect(style["--inverse"]).toBe(STRIDE.primary);
    expect(style["--inverse-foreground"]).toBe("#ffffff");
    expect(style["--secondary-ink"]).toBe(STRIDE.secondary);
    expect(style["--on-accent"]).toBe(STRIDE.primary);
  });

  it("holds for the other shipped palettes with a dark primary", () => {
    for (const c of [
      { ...STRIDE, primary: "#101828", secondary: "#1d4ed8", accent: "#ffa51f" },
      { ...STRIDE, primary: "#2f4a3b", secondary: "#8a5a44", background: "#faf6f0", text: "#2b2a26", accent: "#e8a77a" },
    ]) {
      const style = themeToStyle(settings(c));
      expect(style["--inverse"]).toBe(c.primary);
      expect(style["--secondary-ink"]).toBe(c.secondary);
    }
  });
});

describe("a dark storefront (light primary, dark page)", () => {
  const night = { primary: "#f2f4f7", secondary: "#4f46e5", background: "#0d1117", text: "#f2f4f7", accent: "#c8f031", muted: "#9aa3b2", border: "#232a36" };

  it("draws the bands in a deep shade of the secondary, with readable text", () => {
    const style = themeToStyle(settings(night));
    expect(style["--inverse"]).not.toBe(night.primary);
    expect(style["--inverse"]).toBe(inverseOf(night.primary, night.secondary));
    expect(contrastRatio(style["--inverse"], style["--inverse-foreground"])).toBeGreaterThanOrEqual(4.5);
  });

  it("lightens the secondary only as far as it needs to read on the page", () => {
    const ink = themeToStyle(settings(night))["--secondary-ink"];
    expect(ink).not.toBe(night.secondary);
    expect(contrastRatio(ink, night.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("puts black or white, not the light primary, on the accent", () => {
    expect(themeToStyle(settings(night))["--on-accent"]).toBe("#111111");
  });
});

describe("inverseOf and secondaryInkOf", () => {
  it("fall back safely", () => {
    expect(inverseOf("#ffffff", undefined)).toBe("#111111");
    expect(secondaryInkOf("#222222", "#000000", "#ffffff")).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(secondaryInkOf("#222222", "#000000", "#ffffff"), "#000000")).toBeGreaterThanOrEqual(4.5);
  });
});

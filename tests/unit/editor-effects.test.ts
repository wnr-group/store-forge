import { describe, expect, it } from "vitest";
import { elementCss, elementStyleSchema, fieldsFor } from "@/lib/editor/style";

const css = (base: Record<string, unknown>, control = false) => elementCss([{ id: "blk_1", textScope: false, control, style: { base } as never }]);

describe("effects and gradients", () => {
  it("writes a shadow and a change speed", () => {
    const out = css({ shadow: "medium", transition: "normal" });
    expect(out).toContain("box-shadow:0 6px 16px rgba(0,0,0,.14)");
    expect(out).toContain("transition:all 300ms ease");
  });
  it("writes the hover effects as their own rule", () => {
    const out = css({ hoverScale: 105, hoverOpacity: 80 });
    expect(out).toMatch(/:hover\{transform:scale\(1\.05\);opacity:0\.8\}/);
  });
  it("puts the hover effects of a button on the button inside it", () => {
    expect(css({ hoverScale: 110 }, true)).toContain(":where(a,button):hover{transform:scale(1.1)}");
  });
  it("draws a gradient only when both colours are set", () => {
    expect(css({ gradientFrom: "#ff0000", gradientTo: "#0000ff", gradientAngle: 90 })).toContain("background-image:linear-gradient(90deg,#ff0000,#0000ff)");
    expect(css({ gradientFrom: "#ff0000" })).not.toContain("linear-gradient");
  });
  it("never lets a value outside the lists or ranges through", () => {
    expect(elementStyleSchema.safeParse({ base: { shadow: "0 0 0 red" } }).success).toBe(false);
    expect(elementStyleSchema.safeParse({ base: { hoverScale: 300 } }).success).toBe(false);
    expect(elementStyleSchema.safeParse({ base: { gradientFrom: "red; x" } }).success).toBe(false);
    expect(css({ shadow: "0 0 0 red" })).toBe("");
  });
  it("offers the effects controls as their own group", () => {
    expect(fieldsFor(["effects"]).map((f) => f.key)).toEqual(["shadow", "transition", "hoverScale", "hoverOpacity"]);
  });
});

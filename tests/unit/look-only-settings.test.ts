import { describe, expect, it } from "vitest";
import { isSettingVisible } from "@/lib/templates/engine/descriptor-check";
import { heroSection } from "@/lib/templates/registry/sections/hero";

const field = (id: string) => heroSection.settings.find((s) => s.id === id)!;

describe("settings only some looks draw", () => {
  it("shows the extra hero pictures only in Maison", () => {
    for (const id of ["image2", "image3", "image4"]) {
      expect(isSettingVisible(field(id), {}, "boutique")).toBe(true);
      for (const look of ["standard", "sport", "market"]) expect(isSettingVisible(field(id), {}, look)).toBe(false);
    }
  });
  it("keeps the main hero picture for every look", () => {
    for (const look of ["standard", "boutique", "sport", "market"]) expect(isSettingVisible(field("image"), {}, look)).toBe(true);
  });
  it("shows everything when the look is not known", () => {
    expect(isSettingVisible(field("image2"), {})).toBe(true);
  });
});

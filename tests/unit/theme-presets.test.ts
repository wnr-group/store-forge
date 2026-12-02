import { describe, expect, it } from "vitest";
import { withPresetTokens, withSectionColors } from "../../lib/themes/presets";

const doc = {
  schemaVersion: 1,
  settings: {
    brand: { look: "sport" },
    colors: { primary: "#000000", accent: "#111111", custom: "#222222" },
    pages: { about: { title: "Mine" } },
  },
};

describe("withPresetTokens (the preview of what Apply will save)", () => {
  it("changes only the keys the preset names and keeps every other key and group", () => {
    const out = withPresetTokens(doc, { colors: { primary: "#ffffff" }, buttons: { radius: 8 } }) as { settings: Record<string, unknown>; schemaVersion: number };
    expect(out.settings.colors).toEqual({ primary: "#ffffff", accent: "#111111", custom: "#222222" });
    expect(out.settings.buttons).toEqual({ radius: 8 });
    expect(out.settings.brand).toEqual({ look: "sport" });
    expect(out.settings.pages).toEqual({ about: { title: "Mine" } });
    expect(out.schemaVersion).toBe(1);
  });

  it("does not change the document it was given", () => {
    withPresetTokens(doc, { colors: { primary: "#ffffff" } });
    expect(doc.settings.colors.primary).toBe("#000000");
  });

  it("works on a theme with no settings yet", () => {
    expect(withPresetTokens(null, { colors: { primary: "#ffffff" } })).toEqual({ schemaVersion: 1, settings: { colors: { primary: "#ffffff" } } });
  });
});

describe("withSectionColors (the preview of the footer, announcement bar and bands)", () => {
  const footer = { schemaVersion: 1, sections: { footer: { type: "footer", settings: { backgroundColor: "#1c1917", textColor: "#faf7f2", copyrightText: "x" } } }, order: ["footer"] };
  const rules = [
    { doc: "group_footer" as const, type: "footer", key: "backgroundColor", value: "#111111" },
    { doc: "index" as const, type: "hero", key: "accentColor", value: "#7a1f2b" },
  ];

  it("colours the matching settings of the matching document and nothing else", () => {
    const out = withSectionColors(footer, "group_footer", rules) as typeof footer;
    expect(out.sections.footer.settings).toEqual({ backgroundColor: "#111111", textColor: "#faf7f2", copyrightText: "x" });
  });

  it("leaves another document and the input untouched", () => {
    expect(withSectionColors(footer, "group_announcement", rules)).toBe(footer);
    withSectionColors(footer, "group_footer", rules);
    expect(footer.sections.footer.settings.backgroundColor).toBe("#1c1917");
  });

  it("copes with a missing document", () => {
    expect(withSectionColors(undefined, "index", rules)).toBeUndefined();
  });
});

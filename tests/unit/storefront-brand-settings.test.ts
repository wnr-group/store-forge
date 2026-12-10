import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { validateDocument } from "@/lib/templates/engine/validate";
import { getRegistry } from "@/lib/templates/registry/index";
import { applyThemeError } from "@/lib/themes/apply-error";
import { setThemeSetting, type EditorState } from "@/lib/themes/editor/state";
import { withPresetTokens } from "@/lib/themes/presets";

/** The store's own brand settings: what may be saved, and that other editing never drops them. */

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const image = (tenant: string, name: string) => ({ path: `${tenant}/store/${name}` });

const BRAND = {
  look: "market",
  favicon: image(TENANT, "icon.png"),
  shareImage: image(TENANT, "share.jpg"),
  whatsappEnabled: true,
  whatsappNumber: "+91 98765 43210",
  whatsappMessage: "Hello",
  allowSearchIndexing: false,
};

const check = (brand: Record<string, unknown>) => validateDocument("theme_settings", { schemaVersion: 1, settings: { brand } }, getRegistry(), { tenantId: TENANT });
const paths = (brand: Record<string, unknown>) => check(brand).issues.map((i) => i.path);

describe("brand settings validation", () => {
  it("accepts all six store settings beside the look, and their defaults", () => {
    expect(check(BRAND).issues).toEqual([]);
    expect(check({ favicon: null, shareImage: null, whatsappEnabled: false, whatsappNumber: "", whatsappMessage: "", allowSearchIndexing: true }).ok).toBe(true);
  });

  it("rejects bad values at their own setting", () => {
    expect(paths({ whatsappEnabled: "yes" })).toEqual(["settings.brand.whatsappEnabled"]);
    expect(paths({ allowSearchIndexing: "false" })).toEqual(["settings.brand.allowSearchIndexing"]);
    expect(paths({ whatsappMessage: "a".repeat(301) })).toEqual(["settings.brand.whatsappMessage"]);
    expect(check({ whatsappMessage: "a".repeat(300) }).ok).toBe(true);
    expect(paths({ shareImage: "https://evil.example/a.jpg" })).toContain("settings.brand.shareImage");
    expect(check({ somethingElse: true }).ok).toBe(false);
  });

  it("explains what is wrong with a WhatsApp number", () => {
    const issues = check({ whatsappNumber: "98765 43210" }).issues;
    expect(issues.map((i) => i.path)).toEqual(["settings.brand.whatsappNumber"]);
    expect(issues[0].message).toContain("country code");
  });

  it("rejects another tenant's sharing image", () => {
    const issues = check({ shareImage: image(OTHER, "share.jpg") }).issues;
    expect(issues.map((i) => [i.code, i.path])).toContainEqual(["CROSS_TENANT_PATH", "settings.brand.shareImage"]);
  });

  it("keeps the look limited to the known looks", () => {
    expect(check({ look: "standard" }).ok).toBe(true);
    expect(paths({ look: "neon" })).toEqual(["settings.brand.look"]);
  });
});

describe("editing and presets keep the brand settings", () => {
  const document = { schemaVersion: 1, settings: { brand: BRAND, colors: { primary: "#112233" } } };
  const state = { docs: { t: { templateId: "t", kind: "theme_settings", name: "Theme", revision: 1, document, saved: JSON.stringify(document) } }, selection: null } as unknown as EditorState;
  const brandOf = (s: EditorState) => (s.docs.t.document as { settings: { brand: Record<string, unknown> } }).settings.brand;

  it("changing one setting leaves the others as they were", () => {
    expect(brandOf(setThemeSetting(state, "t", "colors", "primary", "#000000"))).toEqual(BRAND);
    expect(brandOf(setThemeSetting(state, "t", "brand", "whatsappMessage", "New"))).toEqual({ ...BRAND, whatsappMessage: "New" });
  });

  it("applying a style preset keeps them", () => {
    const styled = withPresetTokens(document, { colors: { primary: "#ff0000" } } as never) as typeof document;
    expect(styled.settings.brand).toEqual(BRAND);
  });
});

describe("a refused theme switch", () => {
  const refused = (fieldErrors: Record<string, string>) => new AppError("VALIDATION", "This design has problems that must be fixed first.", fieldErrors, "TEMPLATE_DOCUMENT_INVALID");

  it("names the store settings to check", () => {
    const out = applyThemeError(refused({ "theme_settings.settings.brand.favicon": "bad", "theme_settings.settings.brand.shareImage.path": "bad" })) as AppError;
    expect(out.message).toContain("nothing changed");
    expect(out.message).toContain("Favicon, Social sharing image");
    expect(out.code).toBe("VALIDATION");
  });

  it("still says nothing changed when the problem is elsewhere", () => {
    expect((applyThemeError(refused({ "theme_settings.settings.colors.primary": "bad" })) as AppError).message).toContain("nothing changed");
  });

  it("leaves other errors alone", () => {
    const other = new AppError("CONFLICT", "Busy", undefined, "SOMETHING_ELSE");
    expect(applyThemeError(other)).toBe(other);
    const plain = new Error("network");
    expect(applyThemeError(plain)).toBe(plain);
  });
});

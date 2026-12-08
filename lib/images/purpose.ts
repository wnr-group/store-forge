import type { VariantWidth } from "./variants";

/**
 * What an uploaded picture is for. It decides the largest width class it is stored at; the API then requires a copy at
 * EVERY smaller width class (480, 960, 1600 below the main one), so a purpose's smaller widths always follow from it:
 *   product      480 · 960 · 1600
 *   category     480 · 960 · 1600         (category pages show the picture as a wide banner)
 *   collection   480 · 960 · 1600 · 2400  (full-width collection headers)
 *   banner       480 · 960 · 1600 · 2400  (hero, image banners, About/Contact and other theme pictures; 480 serves phones)
 *   logo         480 only, format kept with transparency. 128 and 512 are not width classes of the API: 480 is the
 *                smallest one, a logo is drawn at most a few hundred pixels wide, and a single small file is all it needs.
 *   social       one JPEG at most 1200 wide, no variants: link previews in other apps read a single file, and not all of
 *                them can show WebP or transparency.
 */
export type ImagePurpose = "product" | "category" | "collection" | "banner" | "logo" | "social";

export const SOCIAL_MAX_WIDTH = 1200;

export const PURPOSE_MAX_WIDTH: Record<Exclude<ImagePurpose, "social">, VariantWidth> = {
  product: 1600,
  category: 1600,
  collection: 2400,
  banner: 2400,
  logo: 480,
};

/** Theme image settings that hold a small mark rather than a picture: logos, the favicon, testimonial avatars. */
const SMALL_IMAGE_SETTINGS = new Set(["logoImage", "favicon", "avatar"]);

/** The purpose of a theme editor image setting, from its id. Every other image setting is a page picture. */
export const purposeForSetting = (settingId: string): ImagePurpose =>
  settingId === "shareImage" ? "social" : SMALL_IMAGE_SETTINGS.has(settingId) ? "logo" : "banner";

/** The purpose an upload scope implies when the caller does not name one. */
export const purposeForScope = (scope: "product" | "collection" | "category" | "store"): ImagePurpose =>
  scope === "store" ? "banner" : scope;

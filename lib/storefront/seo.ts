import type { Metadata } from "next";
import { variantWidthOf, withVariantWidth } from "@/lib/images/variants";
import { publicImageUrl } from "@/lib/storage/paths";
import { THEME_ASSET_REGEX } from "@/lib/templates/engine/schema";

/**
 * Pure helpers for the storefront's search-engine and browser-tab metadata. No I/O, so they are unit tested directly.
 *
 * Titles: a store's pages never carry the platform's name. The store layout replaces the root layout's `%s | <platform>`
 * template with `%s | <store>` (see `storeTitle`), so a page names only itself.
 *
 * Home page: the store's own `metaTitle` / `metaDescription` win; otherwise the store name / description are used. Its title is
 * ABSOLUTE because the home page sits beside the store layout, where only the root layout's template would apply.
 *
 * Link previews: Next.js merges metadata shallowly, so a page that sets `openGraph` REPLACES the layout's. Every such page
 * therefore builds the whole object, picture included, with `shareMetadata`.
 */
export type HomeSeoSource = { name: string; description: string | null; meta_title?: string | null; meta_description?: string | null };

export function homeMetadata(store: HomeSeoSource, image: string | null = null): Metadata {
  const custom = store.meta_title?.trim();
  const title = { absolute: custom || store.name };
  const description = store.meta_description?.trim() || store.description?.trim() || undefined;
  // The plain string form, which is what Open Graph and Twitter need.
  const text = custom || store.name;
  return {
    title,
    description,
    ...shareMetadata({ title: text, description, siteName: store.name, image }),
    twitter: { card: image ? "summary_large_image" : "summary", title: text, description },
  };
}

/**
 * The title settings every page of a store inherits: the store's name when a page names nothing, and "<page> | <store>" for one
 * that does. `%s` is removed from the name inside the template, where it would be read as the place for the page's name.
 */
export function storeTitle(name: string): { absolute: string; template: string } {
  return { absolute: name, template: `%s | ${name.replace(/%(?=%*s)/g, "")}` };
}

/**
 * The Open Graph block of a storefront page. Its title is written out in full, because title templates are not
 * applied to it. Without a picture there is no `images` key at all, so no empty tag is written. Twitter tags are filled in by
 * Next.js from this block.
 */
export function shareMetadata({ title, description, siteName, image }: { title: string; description?: string | null; siteName: string; image: string | null }): Pick<Metadata, "openGraph"> {
  const text = description?.trim();
  return { openGraph: { title, ...(text ? { description: text } : {}), siteName, type: "website", ...(image ? { images: [{ url: image }] } : {}) } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A plain file name: starts with a letter, digit, `_` or `-`, and uses only the characters the upload API generates (`<uuid>.<ext>`). */
const FILE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,119}$/;
/** The image types the upload API accepts (JPEG, PNG, WebP). A favicon is never a video. */
const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp)$/i;

/**
 * True for exactly `<tenant uuid>/store/<file>.<jpg|jpeg|png|webp>`: the shape the upload API gives a store image. Anything else
 * (another folder, a nested path, `..`, a backslash, an empty name, another file type) is false.
 *
 * This checks the SHAPE only. It cannot tell whether the uuid is THIS store's tenant, because the public storefront response does
 * not carry the tenant id. That is enforced when the theme is saved (the Studio editor's `imagePathViolation` and the API's
 * `imageProblem` both require the path to start with the saving tenant's own `<tenantId>/store/`), and the layout endpoint
 * returns only the requested store's published theme.
 */
export function isTenantStoreImagePath(path: unknown): path is string {
  if (typeof path !== "string") return false;
  const parts = path.split("/");
  if (parts.length !== 3) return false;
  const [tenant, folder, file] = parts;
  return UUID.test(tenant) && folder === "store" && FILE_NAME.test(file) && !file.includes("..") && IMAGE_EXTENSION.test(file);
}

/**
 * The favicon URL of the store's PUBLISHED theme (`settings.brand.favicon`, the Studio Brand setting), or null when none is set
 * or the value is not a usable image. `{ asset }` is a picture that ships with a theme (served from /themes); `{ path }` is a file
 * in the store's own image folder, turned into a public storage URL. Exactly one of the two must be present, as the API requires.
 * Free-form strings and other addresses are ignored, so a theme document can never point a browser tab at an arbitrary site.
 */
export function faviconUrlFromTheme(theme: Record<string, unknown> | null | undefined): string | null {
  const { favicon } = brandOf(theme);
  if (!favicon || typeof favicon !== "object" || Array.isArray(favicon)) return null;
  const { path, asset } = favicon as { path?: unknown; asset?: unknown };
  if ((path === undefined) === (asset === undefined)) return null;
  if (path !== undefined) return isTenantStoreImagePath(path) ? publicImageUrl(path) : null;
  return typeof asset === "string" && THEME_ASSET_REGEX.test(asset) && !asset.includes("..") && IMAGE_EXTENSION.test(asset) ? `/themes/${asset}` : null;
}

/** The `brand` settings of a theme document, or an empty object for anything else. */
function brandOf(theme: unknown): Record<string, unknown> {
  const settings = theme && typeof theme === "object" ? (theme as { settings?: unknown }).settings : undefined;
  const brand = settings && typeof settings === "object" ? (settings as { brand?: unknown }).brand : undefined;
  return brand && typeof brand === "object" ? (brand as Record<string, unknown>) : {};
}

/**
 * Search engines are asked to stay away only when the published theme says exactly `false`. A missing, unreadable or odd value
 * changes nothing, so a store can never disappear from search by accident.
 */
export function robotsMetadata(theme: unknown): Pick<Metadata, "robots"> {
  return brandOf(theme).allowSearchIndexing === false ? { robots: { index: false } } : {};
}

/**
 * The public URL of the store's sharing picture (`settings.brand.shareImage`), or null. Only a file in a store image folder
 * counts: other apps need an absolute address, which a theme's own `{ asset }` picture does not have.
 */
export function shareImageFromTheme(theme: unknown): string | null {
  const image = brandOf(theme).shareImage;
  const path = image && typeof image === "object" ? (image as { path?: unknown }).path : undefined;
  return isTenantStoreImagePath(path) ? publicImageUrl(path) : null;
}

/** Wide enough for a link preview; larger stored sizes only make other apps give up on slow or heavy files. */
const PREVIEW_WIDTH = 960;

/**
 * The public URL of a product, collection or category picture for a link preview, or null. Takes the storage path the public
 * API returns (inside a tenant's folder); anything else, such as another address or a video, is ignored.
 */
export function catalogImageUrl(path: unknown): string | null {
  if (typeof path !== "string") return null;
  const parts = path.split("/");
  if (parts.length < 3 || !UUID.test(parts[0]) || parts.some((s) => s === "" || s === "..") || !IMAGE_EXTENSION.test(path)) return null;
  const url = publicImageUrl(path);
  if (!url) return null;
  return (variantWidthOf(url) ?? 0) > PREVIEW_WIDTH ? withVariantWidth(url, PREVIEW_WIDTH) : url;
}

/** Tab icon metadata for a storefront. With no favicon it adds nothing, so the platform icons from the root layout stay. */
export function faviconMetadata(url: string | null): Metadata {
  return url ? { icons: { icon: [{ url }], shortcut: [{ url }] } } : {};
}

/**
 * The platform's own icons. Declared as metadata on the ROOT layout (the files live in /public) instead of as app/favicon.ico and
 * app/icon.png: Next.js always keeps a root app/favicon.ico first in the icon list, so a store's icon could never replace it.
 * A nested layout's `icons` replaces this value completely (metadata merges shallowly).
 */
export const PLATFORM_ICONS: NonNullable<Metadata["icons"]> = {
  icon: [
    { url: "/favicon.ico", sizes: "any" },
    { url: "/icon.png", type: "image/png", sizes: "512x512" },
  ],
};

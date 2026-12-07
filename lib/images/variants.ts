/**
 * Responsive image variants, as the StoreForge API stores them (POST /uploads/signed-urls with `width` and `variants`).
 * One uploaded image is one MAIN file plus a smaller copy for EVERY smaller width class, side by side in the same folder:
 *   {uuid}.r1600.webp   the main file: the only path that is saved anywhere
 *   {uuid}.r960.webp    derived from the main name, never stored
 *   {uuid}.r480.webp
 * A width class is an upper bound: an `.r960` file is at most 960 pixels wide (a smaller original is never enlarged).
 * Paths without a width marker (every image uploaded before variants existed) are a single file and keep working as is.
 * Pure helpers: shared by the image loader (server and browser), the uploader and the tests.
 */
export const VARIANT_WIDTHS = [480, 960, 1600, 2400] as const;
export type VariantWidth = (typeof VARIANT_WIDTHS)[number];

export const isVariantWidth = (w: unknown): w is VariantWidth => (VARIANT_WIDTHS as readonly unknown[]).includes(w);

/** The width classes below `width`: exactly the variants the API requires (and returns) for a main file of that class. */
export const smallerVariantWidths = (width: VariantWidth): VariantWidth[] => VARIANT_WIDTHS.filter((w) => w < width);

/** Same file-name rule as the API: a UUID, the width marker and one of the image extensions, at the end of the path. */
const MARKER = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.r(480|960|1600|2400)\.(jpg|png|webp)$/;

/** Only files of the public products bucket can have variants; any other address is never rewritten. */
const BUCKET_SEGMENT = "/storage/v1/object/public/products/";

/** Splits a URL or path into the part before `?`/`#` and the rest. */
function splitSuffix(src: string): [string, string] {
  const i = src.search(/[?#]/);
  return i === -1 ? [src, ""] : [src.slice(0, i), src.slice(i)];
}

/** The width class of a storage path or public URL whose file name carries a width marker; null for every other one. */
export function variantWidthOf(src: string): VariantWidth | null {
  const m = MARKER.exec(splitSuffix(src)[0]);
  return m ? (Number(m[2]) as VariantWidth) : null;
}

/** The same image at another width class (`.../{uuid}.r960.webp` for 960). Unchanged when `src` has no width marker. */
export function withVariantWidth(src: string, width: VariantWidth): string {
  const [head, tail] = splitSuffix(src);
  const m = MARKER.exec(head);
  if (!m) return src;
  return `${head.slice(0, m.index)}${m[1]}.r${width}.${m[3]}${tail}`;
}

/**
 * The file to load for an image drawn `requested` pixels wide: the smallest stored width class that is at least that
 * wide, never above the main file's own class (the main file when nothing smaller is wide enough). Addresses without a
 * width marker, outside the products bucket, theme assets (/themes/...) and other sites are served as they are: the same
 * file, with the requested width added as a URL fragment (`#w=640`) so the result differs from the input.
 */
export function variantSrcForWidth(src: string, requested: number): string {
  const picked = pickVariantSrc(src, requested);
  // next/image (development) warns that a loader "does not implement width" whenever its output equals its input. The
  // fragment is never sent to the server, so it is the same request and the same cache entry as the plain address, and
  // the file served does not change. blob: and data: addresses never reach a loader (next/image renders them
  // unoptimized) and are left alone.
  if (picked !== src || /^(blob|data):/i.test(src)) return picked;
  return `${src}${src.includes("#") ? "&" : "#"}w=${Math.round(requested)}`;
}

function pickVariantSrc(src: string, requested: number): string {
  if (!src.includes(BUCKET_SEGMENT)) return src;
  const main = variantWidthOf(src);
  if (!main) return src;
  const chosen = VARIANT_WIDTHS.find((w) => w <= main && w >= requested) ?? main;
  return chosen === main ? src : withVariantWidth(src, chosen);
}

/**
 * The width class an image of `sourceWidth` pixels is stored under: the smallest class that holds it, capped at the
 * largest class `maxWidth` its purpose needs. Never a class far above the picture itself, so no two stored files of
 * one image are the same size.
 */
export function widthClassFor(sourceWidth: number, maxWidth: VariantWidth): VariantWidth {
  return VARIANT_WIDTHS.find((w) => w <= maxWidth && w >= sourceWidth) ?? maxWidth;
}

/**
 * True when `src` (a clicked picture's address, possibly a smaller variant of it) shows the image saved at `storedPath`.
 * A path with a width marker matches any width class of its own image; any other path must appear as is.
 */
export function showsStoredImage(src: string, storedPath: string): boolean {
  if (src.includes(storedPath)) return true;
  const m = MARKER.exec(storedPath);
  if (!m) return false;
  const family = storedPath.slice(0, m.index + m[1].length);
  const [head] = splitSuffix(src);
  const own = MARKER.exec(head);
  return Boolean(own && own[3] === m[3] && head.slice(0, own.index + own[1].length).endsWith(family));
}

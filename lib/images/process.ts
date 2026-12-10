import { displaySize, inspectImage, INSPECT_BYTES, type ImageInfo } from "./inspect";
import { PURPOSE_MAX_WIDTH, SOCIAL_MAX_WIDTH, type ImagePurpose } from "./purpose";
import { smallerVariantWidths, widthClassFor, type VariantWidth } from "./variants";

/**
 * Prepares a picture for upload in the browser: resized to the width classes its purpose needs, compressed to WebP
 * (JPEG, or PNG when the picture has transparency, where the browser cannot write WebP), never enlarged, upright
 * whatever its EXIF orientation says. Pictures that must not be redrawn (animated ones, ones too large to decode safely,
 * ones whose size cannot be read) are uploaded as they are, the same way every image was uploaded before.
 * A social sharing picture is the exception to the width classes: one JPEG on white (see purpose.ts).
 */

/** One file to upload, ready: the main file and, with a width class, one smaller copy per smaller class. */
export type PreparedImage =
  | { kind: "original"; file: Blob; type: string; reason: OriginalReason }
  /** One redrawn file without a width class. */
  | { kind: "single"; file: Blob; type: string }
  | { kind: "variants"; type: string; width: VariantWidth; main: Blob; variants: { width: VariantWidth; file: Blob }[] };

export type OriginalReason = "animated" | "unreadable" | "too-many-pixels" | "not-an-image" | "failed";

/** Above this the decoded picture alone would take more than ~160 MB, too much for a phone: such a file is sent as is. */
export const MAX_SOURCE_PIXELS = 40_000_000;
/** The largest canvas iOS Safari draws (4096 x 4096); bigger canvases come out blank there. */
export const MAX_CANVAS_PIXELS = 16_777_216;
/** A picture that already fits the smallest class and is this small is uploaded untouched: redrawing it gains nothing. */
export const KEEP_SMALL_BYTES = 200 * 1024;
export const WEBP_QUALITY = 0.8;
export const JPEG_QUALITY = 0.85;
/** The API refuses any single file above this. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** What `prepareImage` decided before drawing anything. Pure, so it is tested without a browser. */
export type Plan =
  | { kind: "original"; reason: OriginalReason }
  | { kind: "keep"; width: VariantWidth }
  | { kind: "social"; w: number; h: number }
  | { kind: "resize"; width: VariantWidth; sizes: { width: VariantWidth; w: number; h: number }[] };

export function planImage(file: { type: string; size: number }, info: ImageInfo | null, purpose: ImagePurpose): Plan {
  if (!IMAGE_TYPES.includes(file.type)) return { kind: "original", reason: "not-an-image" };
  if (!info) return { kind: "original", reason: "unreadable" };
  if (info.animated) return { kind: "original", reason: "animated" };
  if (info.width * info.height > MAX_SOURCE_PIXELS) return { kind: "original", reason: "too-many-pixels" };
  const shown = displaySize(info);
  if (purpose === "social") return { kind: "social", ...fitSize(shown.width, shown.height, SOCIAL_MAX_WIDTH) };
  const width = widthClassFor(shown.width, PURPOSE_MAX_WIDTH[purpose]);
  // Already small enough for the smallest class (a logo, an icon): the file itself is the 480 file. A rotated JPEG stays
  // upright: browsers apply the EXIF orientation when they show it.
  if (width === 480 && shown.width <= 480 && file.size <= KEEP_SMALL_BYTES) return { kind: "keep", width };
  const sizes = [width, ...smallerVariantWidths(width).reverse()].map((w) => ({ width: w, ...fitSize(shown.width, shown.height, w) }));
  return { kind: "resize", width, sizes };
}

/** The size a picture is drawn at for a width class: at most `maxWidth` wide, never enlarged, within the canvas limit. */
export function fitSize(width: number, height: number, maxWidth: number): { w: number; h: number } {
  let w = Math.min(width, maxWidth);
  let h = Math.max(1, Math.round((height * w) / width));
  if (w * h > MAX_CANVAS_PIXELS) {
    const f = Math.sqrt(MAX_CANVAS_PIXELS / (w * h));
    w = Math.max(1, Math.floor(w * f));
    h = Math.max(1, Math.floor(h * f));
  }
  return { w, h };
}

/** A decoded picture, upright. */
export type Decoded = { source: unknown; width: number; height: number; close(): void };
/** A drawn surface. */
export type Surface = { source: unknown; width: number; height: number; release(): void };

/** The browser operations, injected so the steps above and below are tested with fakes. */
export type ImageEnv = {
  decode(file: Blob): Promise<Decoded>;
  /** Draws `from` (a decoded picture or another surface) scaled to `w` x `h`, smoothing on, over `background` when given. */
  draw(from: { source: unknown; width: number; height: number }, w: number, h: number, background?: string): Surface;
  /** The browser's encoding of the surface. A browser that cannot write the type returns a PNG instead (canvas rule). */
  encode(surface: Surface, type: string, quality?: number): Promise<Blob>;
  /** True when any pixel is not fully opaque. */
  hasAlpha(surface: Surface): boolean;
};

export async function prepareImage(file: Blob & { type: string }, purpose: ImagePurpose, env: ImageEnv = browserImageEnv()): Promise<PreparedImage> {
  const head = new Uint8Array(await file.slice(0, INSPECT_BYTES).arrayBuffer());
  const plan = planImage(file, inspectImage(head), purpose);
  if (plan.kind === "original") return { kind: "original", file, type: file.type, reason: plan.reason };
  if (plan.kind === "keep") return { kind: "variants", type: file.type, width: plan.width, main: file, variants: [] };
  try {
    if (plan.kind === "social") return await toSocialJpeg(file, plan, env);
    return await resizeAll(file, plan, env);
  } catch {
    // A browser that cannot decode or draw this picture: upload it the way it always was.
    return { kind: "original", file, type: file.type, reason: "failed" };
  }
}

/** Always redrawn, even when already small: the result is upright, opaque and a JPEG whatever was chosen. */
async function toSocialJpeg(file: Blob, plan: Extract<Plan, { kind: "social" }>, env: ImageEnv): Promise<PreparedImage> {
  const decoded = await env.decode(file);
  let surface: Surface | undefined;
  try {
    // Transparent parts become white; JPEG would otherwise turn them black.
    surface = stepDown(env, decoded, plan.w, plan.h, [], "#ffffff");
    const jpeg = await env.encode(surface, "image/jpeg", JPEG_QUALITY);
    if (jpeg.type !== "image/jpeg") throw new Error("The browser wrote an unexpected image type.");
    if (jpeg.size > MAX_FILE_BYTES) throw new Error("A resized image is still larger than 5 MB.");
    return { kind: "single", file: jpeg, type: "image/jpeg" };
  } finally {
    surface?.release();
    decoded.close();
  }
}

async function resizeAll(file: Blob & { type: string }, plan: Extract<Plan, { kind: "resize" }>, env: ImageEnv): Promise<PreparedImage> {
  const decoded = await env.decode(file);
  const surfaces: { width: VariantWidth; surface: Surface }[] = [];
  try {
    // Largest first; each smaller copy is drawn from the one before it, halving at most per step, which keeps the
    // result sharp in browsers that only smooth with a simple filter.
    let from: { source: unknown; width: number; height: number } = decoded;
    for (const s of plan.sizes) {
      from = stepDown(env, from, s.w, s.h, surfaces);
      surfaces.push({ width: s.width, surface: from as Surface });
    }
    decoded.close();

    let type = "image/webp";
    let quality: number | undefined = WEBP_QUALITY;
    const mainBlob = await env.encode(surfaces[0].surface, type, quality);
    let main = mainBlob;
    if (mainBlob.type !== "image/webp") {
      // No WebP encoder (older Safari): JPEG, unless the picture needs its transparency kept (checked on the smallest copy).
      const transparent = file.type !== "image/jpeg" && env.hasAlpha(surfaces[surfaces.length - 1].surface);
      type = transparent ? "image/png" : "image/jpeg";
      quality = transparent ? undefined : JPEG_QUALITY;
      main = type === "image/png" && mainBlob.type === "image/png" ? mainBlob : await env.encode(surfaces[0].surface, type, quality);
    }
    const variants: { width: VariantWidth; file: Blob }[] = [];
    for (const s of surfaces.slice(1)) variants.push({ width: s.width, file: await env.encode(s.surface, type, quality) });
    for (const f of [main, ...variants.map((v) => v.file)]) {
      if (f.type !== type) throw new Error("The browser wrote an unexpected image type.");
      if (f.size > MAX_FILE_BYTES) throw new Error("A resized image is still larger than 5 MB.");
    }
    return { kind: "variants", type, width: plan.width, main, variants: variants.sort((a, b) => a.width - b.width) };
  } finally {
    for (const s of surfaces) s.surface.release();
    decoded.close();
  }
}

/** Draws `from` down to `w` x `h`, through halving steps when the drop is larger than 2x. Intermediates are released. */
function stepDown(env: ImageEnv, from: { source: unknown; width: number; height: number }, w: number, h: number, kept: { surface: Surface }[], background?: string): Surface {
  let current = from;
  while (current.width / 2 > w) {
    const next = env.draw(current, Math.round(current.width / 2), Math.max(1, Math.round(current.height / 2)));
    if (current !== from && !kept.some((k) => k.surface === current)) (current as Surface).release();
    current = next;
  }
  const out = env.draw(current, w, h, background);
  if (current !== from && !kept.some((k) => k.surface === current)) (current as Surface).release();
  return out;
}

/** The real browser implementation: createImageBitmap (upright), canvas drawing and canvas encoding. */
export function browserImageEnv(): ImageEnv {
  const canvas = (w: number, h: number): HTMLCanvasElement | OffscreenCanvas => {
    if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  return {
    async decode(file) {
      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch {
        // Browsers without the options argument apply the EXIF orientation by default.
        bitmap = await createImageBitmap(file);
      }
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    },
    draw(from, w, h, background) {
      const c = canvas(w, h);
      const ctx = c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
      if (!ctx) throw new Error("Canvas is not available.");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(from.source as CanvasImageSource, 0, 0, w, h);
      return {
        source: c,
        width: w,
        height: h,
        release: () => {
          // Shrinking a canvas frees its pixel memory right away (Safari keeps it until garbage collection otherwise).
          c.width = 0;
          c.height = 0;
        },
      };
    },
    encode(surface, type, quality) {
      const c = surface.source as HTMLCanvasElement | OffscreenCanvas;
      if ("convertToBlob" in c) return c.convertToBlob({ type, quality });
      return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode the image."))), type, quality));
    },
    hasAlpha(surface) {
      const c = surface.source as HTMLCanvasElement | OffscreenCanvas;
      const ctx = c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
      if (!ctx) return true;
      const data = ctx.getImageData(0, 0, surface.width, surface.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
      return false;
    },
  };
}

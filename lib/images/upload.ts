import type { PreparedImage } from "./process";
import type { VariantWidth } from "./variants";

/**
 * The wire format of `POST /uploads/signed-urls` (StoreForge API) and the upload of one prepared image. Pure: the
 * signed-URL request, the PUT and the discard call are passed in, so every path is tested without a browser.
 */

/** One requested file. `width` and `variants` are sent only for an image prepared with variants. */
export type UploadFileRequest = { type: string; size: number; width?: VariantWidth; variants?: { width: VariantWidth; size: number }[] };
/** The links for one requested file; `width` and `variants` come back only when they were asked for. */
export type UploadTarget = { path: string; token: string; signedUrl: string; width?: number; variants?: { width: number; path: string; token: string; signedUrl: string }[] };

/** The request entry for a prepared image: every smaller width class in ascending order, as the API requires. */
export function uploadRequestFor(p: PreparedImage): UploadFileRequest {
  if (p.kind !== "variants") return { type: p.type, size: p.file.size };
  return {
    type: p.type,
    size: p.main.size,
    width: p.width,
    variants: [...p.variants].sort((a, b) => a.width - b.width).map((v) => ({ width: v.width, size: v.file.size })),
  };
}

export type UploadDeps = {
  put(signedUrl: string, file: Blob, onProgress: (pct: number) => void): Promise<void>;
  /** `POST /uploads/discard` with the main path (the API removes its variants with it). Throws or returns an error message. */
  discard(paths: string[]): Promise<string | null>;
};

export type UploadOutcome =
  | { ok: true; path: string }
  | { ok: false; error: string; /** Set when the partly uploaded files could not be cleaned up. */ cleanupError?: string };

/**
 * Uploads the main file and every variant of one image, all at once, and only then gives back the main path (the only
 * path ever saved). If any file fails, the files of this image that did arrive are discarded through the API, and the
 * upload error is what the caller reports; a failed clean-up is reported next to it, never instead of it.
 */
export async function uploadPrepared(p: PreparedImage, target: UploadTarget, deps: UploadDeps, onProgress: (pct: number) => void): Promise<UploadOutcome> {
  const files: { url: string; file: Blob }[] = [];
  try {
    if (p.kind !== "variants") files.push({ url: target.signedUrl, file: p.file });
    else {
      files.push({ url: target.signedUrl, file: p.main });
      for (const v of p.variants) {
        const t = target.variants?.find((x) => x.width === v.width);
        if (!t) throw new Error("The upload links did not include every image size. Please try again.");
        files.push({ url: t.signedUrl, file: v.file });
      }
      if ((target.variants?.length ?? 0) !== p.variants.length || target.width !== p.width) throw new Error("The upload links did not match the image sizes. Please try again.");
    }
  } catch (e) {
    // Nothing was sent yet, but the API has handed out names: there is nothing to clean up.
    return { ok: false, error: e instanceof Error ? e.message : "Upload failed" };
  }

  // Progress is the share of all bytes sent, so the bar moves smoothly whatever finishes first.
  const total = files.reduce((s, f) => s + f.file.size, 0) || 1;
  const sent = files.map(() => 0);
  const report = () => onProgress(Math.min(100, Math.round((sent.reduce((a, b) => a + b, 0) / total) * 100)));

  const results = await Promise.allSettled(
    files.map((f, i) =>
      deps.put(f.url, f.file, (pct) => {
        sent[i] = (pct / 100) * f.file.size;
        report();
      }),
    ),
  );
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (!failed) return { ok: true, path: target.path };

  const error = failed.reason instanceof Error ? failed.reason.message : "Upload failed";
  // A main file without variants needs no clean-up beyond itself, but it is discarded the same way. Paths that never
  // arrived are ignored by the API.
  let cleanupError: string | undefined;
  try {
    cleanupError = (await deps.discard([target.path])) ?? undefined;
  } catch (e) {
    cleanupError = e instanceof Error ? e.message : "Clean-up failed";
  }
  return cleanupError ? { ok: false, error, cleanupError } : { ok: false, error };
}

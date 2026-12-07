"use client";

import type { ImageLoaderProps } from "next/image";
import { variantSrcForWidth } from "./variants";

/**
 * The `next/image` loader of the whole app (next.config.ts `images.loaderFile`). Images are never sent through Next's
 * built-in optimizer route: a stored image whose name carries a width marker (`{uuid}.r1600.webp`) is served as the
 * smallest pre-made variant wide enough for each `srcset` width, and every other address (older uploads, theme pictures
 * under /themes, other sites) is used exactly as given. `quality` is ignored: the files were already compressed in the
 * browser before upload.
 */
export default function storeImageLoader({ src, width }: ImageLoaderProps): string {
  return variantSrcForWidth(src, width);
}

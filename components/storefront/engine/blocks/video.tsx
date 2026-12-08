import { imageRawPath, publicImageUrl } from "@/lib/storage/paths";
import type { ComponentNode } from "@/lib/templates/document";
import { videoSourceOf } from "@/lib/templates/blocks-media";
import { blockMarkers } from "../markers";
import type { RenderContext } from "../types";

const RATIOS = ["16/9", "4/3", "1/1", "9/16"] as const;

/**
 * A video: YouTube and Vimeo in their own player (privacy-friendly host, sandboxed), or a direct video file. Anything else draws
 * nothing on the storefront (and a hint in the editor), so a merchant can never put another site or script in the page here.
 */
export function VideoBlock({ node, context, blockId }: { node: ComponentNode; context: RenderContext; blockId?: string }) {
  const source = videoSourceOf(node.settings?.url);
  const ratio = RATIOS.find((r) => r === node.settings?.ratio) ?? "16/9";
  const controls = node.settings?.controls !== false;
  const autoplay = node.settings?.autoplay === true;
  const poster = publicImageUrl(imageRawPath(node.settings?.poster as never));
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = blockMarkers(blockId, isPreview, node);
  const box = "relative w-full overflow-hidden rounded-lg bg-black";

  if (!source) {
    return isPreview ? (
      <div className="flex w-full items-center justify-center rounded-lg border border-dashed border-muted-foreground/30 bg-muted/40 p-6 text-xs text-muted-foreground" style={{ aspectRatio: ratio }} {...sfProps}>
        Add a YouTube or Vimeo link, or a link to a video file
      </div>
    ) : null;
  }
  if (source.kind === "file") {
    return (
      <div className={box} style={{ aspectRatio: ratio }} {...sfProps}>
        <video className="absolute inset-0 size-full object-cover" src={source.src} poster={poster ?? undefined} controls={controls} muted={autoplay} autoPlay={autoplay} loop={autoplay} playsInline preload="metadata" />
      </div>
    );
  }
  return (
    <div className={box} style={{ aspectRatio: ratio }} {...sfProps}>
      <iframe
        className="absolute inset-0 size-full border-0"
        src={source.src}
        title="Video"
        loading="lazy"
        allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      />
    </div>
  );
}

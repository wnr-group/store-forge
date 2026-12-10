import type { ComponentNode } from "@/lib/templates/document";
import { blockMarkers } from "../markers";
import type { RenderContext } from "../types";

/** Empty room between two elements, with its own height on phones when the merchant sets one. */
export function SpacerBlock({ node, context, blockId }: { node: ComponentNode; context: RenderContext; blockId?: string }) {
  const height = Math.max(4, Math.min(200, Number(node.settings?.height) || 32));
  const mobile = Math.max(0, Math.min(200, Number(node.settings?.mobileHeight) || 0));
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = blockMarkers(blockId, isPreview, node);
  const guide = isPreview ? "rounded-sm border border-dashed border-muted-foreground/30" : "";
  return mobile > 0 ? (
    <div aria-hidden {...sfProps}>
      <div className={`hidden md:block ${guide}`} style={{ height }} />
      <div className={`md:hidden ${guide}`} style={{ height: mobile }} />
    </div>
  ) : (
    <div aria-hidden className={guide} style={{ height }} {...sfProps} />
  );
}

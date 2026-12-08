import type { ComponentNode } from "@/lib/templates/document";
import { HEX_COLOR_REGEX } from "@/lib/templates/engine/schema";
import { blockMarkers } from "../markers";
import type { RenderContext } from "../types";

const STYLES = ["solid", "dashed", "dotted"] as const;

/** A line between two parts of a page. */
export function DividerBlock({ node, context, blockId }: { node: ComponentNode; context: RenderContext; blockId?: string }) {
  const style = STYLES.find((s) => s === node.settings?.lineStyle) ?? "solid";
  const thickness = Math.max(1, Math.min(8, Number(node.settings?.thickness) || 1));
  const width = Math.max(10, Math.min(100, Number(node.settings?.width) || 100));
  const color = typeof node.settings?.color === "string" && HEX_COLOR_REGEX.test(node.settings.color) ? node.settings.color : "#cbd5e1";
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = blockMarkers(blockId, isPreview, node);
  return (
    <div className="py-2" {...sfProps}>
      <hr role="separator" className="mx-auto border-0" style={{ width: `${width}%`, borderTop: `${thickness}px ${style} ${color}` }} />
    </div>
  );
}

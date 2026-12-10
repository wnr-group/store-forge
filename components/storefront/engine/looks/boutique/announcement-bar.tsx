import { StoreLink as Link } from "@/components/storefront/store-link";
import { cn } from "@/lib/utils";
import { renderBlockComponent } from "../../blocks";
import { SHELL } from "./shell";
import type { SectionProps } from "..";

/** Boutique announcement bar: a slim strip of small, tracked capitals in the colours the store chose. */
export function BoutiqueAnnouncementBar({ node, context, sectionId }: SectionProps) {
  const text = (node.settings?.text as string) ?? "";
  const link = (node.settings?.link as string) ?? "";
  const backgroundColor = (node.settings?.backgroundColor as string) ?? "#10362f";
  const textColor = (node.settings?.textColor as string) ?? "#d5e3da";
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};
  // Blocks the merchant added (more text, links, social links) are drawn beside the message, as in the standard bar.
  const extra = (node.block_order ?? []).map((id) => (node.blocks?.[id] ? renderBlockComponent(node.blocks[id], context, id) : null));
  if (!text && extra.length === 0) return null;
  const label = link ? (
    <Link href={link} className="underline-offset-4 hover:underline">
      {text}
    </Link>
  ) : (
    <span>{text}</span>
  );
  return (
    <div className="w-full" style={{ backgroundColor, color: textColor }} {...sfProps}>
      <div className={cn(SHELL, "flex flex-wrap gap-x-4 min-h-9 items-center justify-center py-2 text-center text-[11px] font-normal uppercase leading-snug tracking-[0.12em]")}>{text ? label : null}{extra}</div>
    </div>
  );
}

import { StoreLink as Link } from "@/components/storefront/store-link";
import type { SectionProps } from "..";
import { WRAP } from "./ui";
import { cn } from "@/lib/utils";
import { renderBlockComponent } from "../../blocks";

/** Market announcement bar: a slim, dense strip of centred small text above the dark header. */
export function MarketAnnouncementBar({ node, context, sectionId }: SectionProps) {
  const text = (node.settings?.text as string) ?? "";
  const link = (node.settings?.link as string) ?? "";
  const backgroundColor = (node.settings?.backgroundColor as string) ?? "var(--secondary)";
  const textColor = (node.settings?.textColor as string) ?? "#ffffff";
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
      <div className={cn(WRAP, "flex flex-wrap gap-x-4 min-h-[28px] items-center justify-center py-1 text-center text-xs font-medium leading-snug")}>{text ? label : null}{extra}</div>
    </div>
  );
}

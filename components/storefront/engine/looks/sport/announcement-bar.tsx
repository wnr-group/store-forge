import { StoreLink as Link } from "@/components/storefront/store-link";
import { cn } from "@/lib/utils";
import { renderBlockComponent } from "../../blocks";
import { themeToStyle } from "@/lib/templates/engine/theme-style";
import type { SectionProps } from "..";
import { SHELL } from "./ui";

/** Sport announcement bar: a slim strip in the theme's dark band colour with centred, semi-bold text. A stock navy and white (or nothing set) follows the theme. */
export function SportAnnouncementBar({ node, context, sectionId }: SectionProps) {
  const text = (node.settings?.text as string) ?? "";
  const link = (node.settings?.link as string) ?? "";
  const setBg = String(node.settings?.backgroundColor ?? "").trim().toLowerCase();
  const setText = String(node.settings?.textColor ?? "").trim().toLowerCase();
  const followsBg = !setBg || setBg === "#0d1033";
  const t = themeToStyle(context.theme);
  const backgroundColor = followsBg ? "var(--inverse, var(--primary))" : setBg;
  const textColor = followsBg && (!setText || setText === "#ffffff") ? t["--inverse-foreground"] ?? "#ffffff" : String(node.settings?.textColor ?? "#ffffff");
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
      <div className={cn(SHELL, "flex flex-wrap gap-x-4 min-h-[31px] items-center justify-center py-1.5 text-center text-[14px] font-semibold leading-snug")}>{text ? label : null}{extra}</div>
    </div>
  );
}

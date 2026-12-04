import { themeToStyle } from "@/lib/templates/engine/theme-style";
import { FooterSection } from "../../sections/footer";
import type { SectionProps } from "..";

/** The navy the Stride theme ships its footer in, and the deeper indigo the LESPARO footer uses. */
const STOCK_NAVY = "#0d1033";
const INDIGO_DEEP = "#12164c";

/**
 * Sport footer: the engine's footer in the theme's dark band colour (`--inverse`: the primary, or a deep secondary on a dark
 * storefront). A footer still on the theme's stock navy (or with no colour set) follows the theme, so a preset restyles it;
 * the stock Stride navy itself is drawn in LESPARO's deep indigo, as it always was. A colour the merchant chose in the editor
 * is left alone.
 */
export function SportFooter({ node, context, sectionId }: SectionProps) {
  const set = String(node.settings?.backgroundColor ?? "").trim().toLowerCase();
  if (set && set !== STOCK_NAVY) return <FooterSection node={node} context={context} sectionId={sectionId} />;
  const style = themeToStyle(context.theme);
  const band = style["--inverse"]?.toLowerCase();
  const backgroundColor = !band || band === STOCK_NAVY ? INDIGO_DEEP : band;
  const setText = String(node.settings?.textColor ?? "").trim().toLowerCase();
  const textColor = !setText || setText === "#ffffff" ? (style["--inverse-foreground"] ?? "#ffffff") : node.settings?.textColor;
  return <FooterSection node={{ ...node, settings: { ...node.settings, backgroundColor, textColor } }} context={context} sectionId={sectionId} />;
}

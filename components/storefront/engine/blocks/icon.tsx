import {
  Award, BadgeCheck, CreditCard, Clock, Gift, Globe, Headphones, Heart, Leaf, Lock, Mail, MapPin, Package, Percent, Phone,
  RefreshCw, ShieldCheck, Smile, Sparkles, Star, ThumbsUp, Truck, Users, Zap, type LucideIcon,
} from "lucide-react";
import { StoreLink } from "@/components/storefront/store-link";
import type { ComponentNode } from "@/lib/templates/document";
import { isIconName, type IconName } from "@/lib/templates/blocks-media";
import { safeUrl } from "@/lib/templates/engine/schema";
import { blockMarkers } from "../markers";
import type { RenderContext } from "../types";

const ICONS: Record<IconName, LucideIcon> = {
  star: Star, heart: Heart, "shield-check": ShieldCheck, truck: Truck, package: Package, "refresh-cw": RefreshCw, phone: Phone, mail: Mail,
  "map-pin": MapPin, clock: Clock, gift: Gift, leaf: Leaf, award: Award, "credit-card": CreditCard, lock: Lock, sparkles: Sparkles,
  percent: Percent, "thumbs-up": ThumbsUp, smile: Smile, globe: Globe, zap: Zap, users: Users, headphones: Headphones, "badge-check": BadgeCheck,
};
const JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end" } as const;

/** An icon from a closed list, in the text colour of its place (the merchant's text colour for the block changes it). */
export function IconBlock({ node, context, blockId }: { node: ComponentNode; context: RenderContext; blockId?: string }) {
  const name = isIconName(node.settings?.icon) ? node.settings.icon : "star";
  const Icon = ICONS[name];
  const size = Math.max(16, Math.min(96, Number(node.settings?.size) || 32));
  const alignment = (["left", "center", "right"] as const).find((a) => a === node.settings?.alignment) ?? "left";
  const description = typeof node.settings?.description === "string" ? node.settings.description.trim().slice(0, 120) : "";
  const link = typeof node.settings?.link === "string" && node.settings.link.trim() ? safeUrl(node.settings.link.trim()) : null;
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = blockMarkers(blockId, isPreview, node);
  const glyph = <Icon width={size} height={size} aria-hidden={description ? undefined : true} aria-label={description || undefined} role={description ? "img" : undefined} />;
  return (
    <div className={`flex ${JUSTIFY[alignment]}`} {...sfProps}>
      {link ? <StoreLink href={link} aria-label={description || undefined} className="inline-flex">{glyph}</StoreLink> : glyph}
    </div>
  );
}

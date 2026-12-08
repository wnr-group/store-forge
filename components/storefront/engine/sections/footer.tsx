import React from "react";
import type { ComponentNode } from "@/lib/templates/document";
import type { RenderContext } from "../types";
import { renderBlockComponent } from "../blocks";

import { CONTAINER } from "../ui";
import { cn } from "@/lib/utils";
import { usePlatformName } from "@/components/shared/platform-name";
interface FooterSectionProps {
  node: ComponentNode;
  context: RenderContext;
  sectionId?: string;
}

/** Static class names (Tailwind reads them from the source): the footer's columns on a wide screen. */
const COLUMNS: Record<number, string> = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5" };

/** The payment methods the merchant listed, as short names, at most eight. */
export function paymentBadges(settings: Record<string, unknown> | undefined): string[] {
  if (settings?.showPaymentIcons !== true) return [];
  const raw = typeof settings.paymentMethods === "string" ? settings.paymentMethods : "Visa, Mastercard, UPI, RuPay";
  return raw.split(",").map((s) => s.trim().slice(0, 24)).filter(Boolean).slice(0, 8);
}

export function FooterSection({ node, context, sectionId }: FooterSectionProps) {
  const store = context.store;
  const platformName = usePlatformName();
  const backgroundColor = (node.settings?.backgroundColor as string) ?? "#f8fafc";
  const textColor = (node.settings?.textColor as string) ?? "#0f172a";

  const blocks = node.blocks ?? {};
  const blockOrder = node.block_order ?? Object.keys(blocks);
  // Social links are not columns: they are gathered into one row under the columns, in the order they were added.
  const isSocial = (id: string) => blocks[id]?.type === "social-link";
  const columnIds = blockOrder.filter((id) => !isSocial(id));
  const socialIds = node.settings?.showSocial === false ? [] : blockOrder.filter(isSocial);

  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};
  const columns = COLUMNS[Number(node.settings?.columns)] ?? COLUMNS[4];
  const payments = paymentBadges(node.settings);

  // "Powered by" is platform branding: it is always shown and the merchant cannot change or remove it.

  return (
    <footer
      className="border-t border-border mt-auto w-full transition-colors"
      style={{ backgroundColor, color: textColor, ["--foreground" as string]: textColor, ["--muted-foreground" as string]: `color-mix(in srgb, ${textColor} 72%, ${backgroundColor})` }}
      {...sfProps}
    >
      <div className={cn(CONTAINER, "py-12 sm:py-16")}>
        {columnIds.length > 0 ? (
          <div className={cn("grid grid-cols-2 gap-x-6 gap-y-10 pb-10 border-b border-current/15", columns, "[&>*:first-child]:col-span-2 md:[&>*:first-child]:col-span-1")}>
            {columnIds.map((blockId) => renderBlockComponent(blocks[blockId], context, blockId))}
          </div>
        ) : null}
        {socialIds.length > 0 ? (
          <div className={cn("flex flex-wrap items-center justify-center gap-2.5 py-6 sm:justify-start", columnIds.length === 0 && "border-b border-current/15")}>
            {socialIds.map((blockId) => renderBlockComponent(blocks[blockId], context, blockId))}
          </div>
        ) : null}

        {payments.length > 0 ? (
          <ul aria-label="Payment methods" className="flex flex-wrap items-center justify-center gap-2 py-5 sm:justify-start">
            {payments.map((name) => (
              <li key={name} className="rounded-md border border-current/25 px-2.5 py-1 text-[11px] font-semibold tracking-wide opacity-80">
                {name}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="pt-6 text-center text-xs opacity-70 sm:text-sm">
          <span>{store.name}</span>{" "}
          <span data-sf-locked="">{`· Powered by ${platformName}`}</span>
        </div>
      </div>
    </footer>
  );
}

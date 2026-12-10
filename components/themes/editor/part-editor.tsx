"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { PART_CAPABILITIES, PART_ORDER_SETTING_KEY, partLabel, readPartOrder, readPartStyle, type HeaderPartKey } from "@/lib/editor/parts";
import { Button } from "@/components/ui/button";
import type { ElementSpec } from "@/lib/editor/adapter";
import type { StyleDevice, StyleKey } from "@/lib/editor/style";
import type { ComponentNode } from "@/lib/templates/document";
import { isSettingVisible } from "@/lib/templates/engine/descriptor-check";
import type { SettingDescriptor } from "@/lib/templates/engine/descriptors";
import { cn } from "@/lib/utils";
import { SettingField } from "./setting-field";
import { StylePanel } from "./style-panel";

/** What each part is made of: the header settings that belong to it (its picture, size and link; whether it is shown or added). */
const PART_SETTINGS: Record<HeaderPartKey, { groups?: string[]; ids?: string[] }> = {
  logo: { groups: ["Logo"] },
  search: { ids: ["showSearch"] },
  account: { ids: ["showAccount", "addAccount"] },
  cart: { ids: ["showCart"] },
  wishlist: { ids: ["showWishlist", "addWishlist"] },
};

/** The style controls a part offers: it is an icon, a field or a picture, so colour, background, spacing, size, border, effects and visibility. */
const PART_SPEC: ElementSpec = { capabilities: PART_CAPABILITIES, textScope: false };

type Props = {
  docId: string;
  sectionId: string;
  part: HeaderPartKey;
  /** The header the part belongs to. */
  section: ComponentNode;
  descriptors: SettingDescriptor[];
  device: StyleDevice;
  disabled: boolean;
  onSetting: (docId: string, sectionId: string, blockId: string | undefined, key: string, value: unknown) => void;
  onPartStyle: (docId: string, sectionId: string, part: HeaderPartKey, device: StyleDevice, key: StyleKey, value: unknown) => void;
  onResetPart: (docId: string, sectionId: string, part: HeaderPartKey) => void;
  onSelectHeader: () => void;
};

/** One part of a header selected on its own: its own settings (Content) and its own style (Style), apart from the rest of the header. */
export function PartEditor({ docId, sectionId, part, section, descriptors, device, disabled, onSetting, onPartStyle, onResetPart, onSelectHeader }: Props) {
  const [tab, setTab] = useState<"content" | "style">("content");
  const title = partLabel(part);
  const wanted = PART_SETTINGS[part];
  const values = { ...Object.fromEntries(descriptors.map((x) => [x.id, x.default])), ...section.settings };
  const settings = descriptors.filter((d) => (wanted.groups?.includes(d.group ?? "") || wanted.ids?.includes(d.id)) && isSettingVisible(d, values));
  return (
    <div>
      <header className="sticky top-0 z-10 border-b bg-card">
        <div className="px-4 pt-3 pb-2">
          <nav aria-label="Selected element" className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
            <span>Page</span>
            <ChevronRight className="size-3 shrink-0" aria-hidden />
            <button type="button" className="truncate rounded underline-offset-2 hover:text-foreground hover:underline" onClick={onSelectHeader}>Header</button>
            <ChevronRight className="size-3 shrink-0" aria-hidden />
            <span className="truncate font-medium text-foreground/80">{title}</span>
          </nav>
          <h2 className="mt-1 truncate text-base font-semibold tracking-tight">{title}</h2>
          <p className="text-xs text-muted-foreground">A part of the header. Changes here affect only the {title.toLowerCase()}.</p>
        </div>
        <div className="flex gap-5 px-4" role="tablist" aria-label={`${title} settings`}>
          {(["content", "style"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("-mb-px border-b-2 pt-1 pb-2.5 text-sm font-medium capitalize transition-colors outline-none focus-visible:text-foreground", tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {t}
            </button>
          ))}
        </div>
      </header>
      <div className="space-y-4 p-4">
        {tab === "content" ? (
          <div role="tabpanel" aria-label="Content" className="space-y-4">
            <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">Drag the {title.toLowerCase()} in the preview to move it among the parts around it.</p>
            {Object.keys(readPartOrder(section.settings)).length > 0 ? (
              <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onSetting(docId, sectionId, undefined, PART_ORDER_SETTING_KEY, undefined)}>Put the header parts back in the theme&apos;s order</Button>
            ) : null}
            {settings.length === 0 ? <p className="text-sm text-muted-foreground">This part has no content settings.</p> : null}
            {settings.map((d) => (
              <div key={d.id} data-setting-id={d.id} className="rounded-md">
                <SettingField descriptor={d} value={section.settings?.[d.id]} disabled={disabled} onChange={(value) => onSetting(docId, sectionId, undefined, d.id, value)} />
              </div>
            ))}
          </div>
        ) : (
          <div role="tabpanel" aria-label="Style">
            <StylePanel spec={PART_SPEC} style={readPartStyle(section.settings, part)} device={device} disabled={disabled} onChange={(key, value) => onPartStyle(docId, sectionId, part, device, key, value)} onResetAll={() => onResetPart(docId, sectionId, part)} />
          </div>
        )}
      </div>
    </div>
  );
}

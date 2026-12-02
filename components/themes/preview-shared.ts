import { Monitor, Smartphone, Tablet } from "lucide-react";
import type { TemplateDocument } from "@/lib/templates/document";
import { withSectionColors } from "@/lib/themes/presets";
import type { SectionColorRule } from "@/lib/themes/types";
import type { Device } from "./theme-frame";

/** The three preview sizes of every theme preview. */
export const DEVICES: { id: Device; label: string; icon: typeof Monitor }[] = [
  { id: "desktop", label: "Desktop", icon: Monitor },
  { id: "tablet", label: "Tablet", icon: Tablet },
  { id: "mobile", label: "Mobile", icon: Smartphone },
];

/** The header, footer and announcement documents of a theme, as the frame wants them. */
export function groupsOf(documents: Record<string, Record<string, unknown> | undefined>) {
  return {
    header: (documents.group_header as unknown as TemplateDocument) ?? null,
    footer: (documents.group_footer as unknown as TemplateDocument) ?? null,
    announcement: (documents.group_announcement as unknown as TemplateDocument) ?? null,
  };
}

/** The header, footer and announcement of a theme with a preset's section colours laid over them. */
export function presetGroups(documents: Record<string, Record<string, unknown> | undefined>, rules: SectionColorRule[]) {
  const g = groupsOf(documents);
  return {
    header: withSectionColors(g.header, "group_header", rules),
    footer: withSectionColors(g.footer, "group_footer", rules),
    announcement: withSectionColors(g.announcement, "group_announcement", rules),
  };
}

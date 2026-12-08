import type { SettingDescriptor } from "../engine/descriptors";
import { FONT_KEYS, FONT_REGISTRY, type FontKey } from "../engine/fonts";
import { DEFAULT_LOOK, LOOK_IDS, LOOK_LABELS } from "../looks";
import { ALLOWED_SOCIAL_NETWORKS } from "../engine/schema";
import { DEFAULT_WORDING, WORDING_GROUP, WORDING_KEYS, WORDING_LABELS, WORDING_MAX } from "../../storefront/wording";

/**
 * The closed list of theme setting groups (D24: Brand, Colours, Typography, Layout, Buttons, Product cards,
 * Product page, Social). A descriptor's `group` is one of these ids and is also the key of its object in the stored
 * document: `settings[group][id]`. `productPage` has no descriptors yet (a later phase). `productCards` holds the shopping wording
 * (see lib/storefront/wording.ts; the editor shows it as "Shopping wording"): it is the one group the API allows that was free, so
 * the wording needed no API change. The product card settings of Phase 4 are still to come.
 */
export const THEME_GROUPS = Object.freeze([
  "brand",
  "colors",
  "typography",
  "layout",
  "buttons",
  "productCards",
  "productPage",
  "social",
] as const);
export type ThemeGroup = (typeof THEME_GROUPS)[number];

export function isThemeGroup(value: unknown): value is ThemeGroup {
  return typeof value === "string" && (THEME_GROUPS as readonly string[]).includes(value);
}

/** Select options for a font setting: every registered font, the setting's default font first, labels from the registry. */
function fontOptions(first: FontKey): { label: string; value: string }[] {
  return [first, ...FONT_KEYS.filter((key) => key !== first)].map((key) => ({ label: FONT_REGISTRY[key].name, value: key }));
}

function color(id: string, label: string, def: string): SettingDescriptor {
  return { id, type: "color", label, default: def, group: "colors" };
}

const SOCIAL_LABELS: Record<keyof typeof ALLOWED_SOCIAL_NETWORKS, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  twitter: "Twitter",
  pinterest: "Pinterest",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
};

/** One link per network of the single ALLOWED_SOCIAL_NETWORKS list; a blank default means "no link" (the `url` convention). */
const socialDescriptors: SettingDescriptor[] = (Object.keys(SOCIAL_LABELS) as (keyof typeof SOCIAL_LABELS)[]).map((network) => ({
  id: network,
  type: "url",
  label: `${SOCIAL_LABELS[network]} link`,
  default: "",
  group: "social",
}));

/**
 * The single definition of the theme settings (AC-ENG-001, D5, D24). Ids are the nested keys of the stored document
 * (`settings.colors.primary`, `settings.typography.headingFont`, ...). The generated `themeSettingsSchema`
 * (engine/root-schema.ts), the defaults and the CSS bounds of `themeToCssVars` (engine/theme-css.ts) all read this
 * list, so a bound or default changed here changes validation and CSS together. Every setting is optional in a
 * document; a missing one takes its default here when rendered.
 */
export const themeSettingDescriptors: SettingDescriptor[] = [
  { id: "favicon", type: "image", label: "Favicon", default: null, group: "brand" },
  {
    id: "look",
    type: "select",
    label: "Storefront look",
    default: DEFAULT_LOOK,
    group: "brand",
    help: "How the sections are drawn. Set by the theme.",
    options: LOOK_IDS.map((id) => ({ label: LOOK_LABELS[id], value: id })),
  },
  color("primary", "Primary Color", "#1a5aaa"),
  color("secondary", "Secondary Color", "#64748b"),
  color("background", "Background Color", "#ffffff"),
  color("text", "Text Color", "#0f172a"),
  color("accent", "Accent Color", "#f59e0b"),
  color("muted", "Muted Color", "#94a3b8"),
  color("border", "Border Color", "#e2e8f0"),
  {
    id: "headingFont",
    type: "select",
    label: "Heading Font",
    default: "manrope",
    group: "typography",
    options: fontOptions("manrope"),
  },
  {
    id: "bodyFont",
    type: "select",
    label: "Body Font",
    default: "inter",
    group: "typography",
    options: fontOptions("inter"),
  },
  { id: "baseSize", type: "range", label: "Base Font Size", default: 16, min: 10, max: 40, unit: "px", group: "typography" },
  { id: "headingWeight", type: "number", label: "Heading Weight", default: 700, min: 100, max: 900, group: "typography" },
  { id: "bodyWeight", type: "number", label: "Body Weight", default: 400, min: 100, max: 900, group: "typography" },
  { id: "lineHeight", type: "range", label: "Line Height", default: 1.5, min: 0.8, max: 2.5, step: 0.1, group: "typography" },
  { id: "pageWidth", type: "range", label: "Page Width", default: 1280, min: 800, max: 1920, unit: "px", group: "layout" },
  { id: "gridGap", type: "range", label: "Grid Gap", default: 24, min: 0, max: 100, unit: "px", group: "layout" },
  {
    id: "categoryNavigation",
    type: "toggle",
    label: "Category navigation",
    default: false,
    group: "layout",
    help: "Lets shoppers browse your categories at /categories once the theme is published. No menu link is added for you: link to /categories from your menu to show it.",
  },
  { id: "radius", type: "range", label: "Button Corner Radius", default: 6, min: 0, max: 50, unit: "px", group: "buttons" },
  {
    id: "gridColumnsTablet",
    type: "select",
    label: "Product columns on tablets",
    default: "theme",
    group: "layout",
    options: [{ label: "Theme default", value: "theme" }, { label: "2", value: "2" }, { label: "3", value: "3" }, { label: "4", value: "4" }],
  },
  {
    id: "gridColumnsMobile",
    type: "select",
    label: "Product columns on phones",
    default: "theme",
    group: "layout",
    options: [{ label: "Theme default", value: "theme" }, { label: "1", value: "1" }, { label: "2", value: "2" }, { label: "3", value: "3" }],
    help: "How many products sit side by side in a grid on a phone.",
  },
  {
    id: "cardImageRatio",
    type: "select",
    label: "Product picture shape",
    default: "theme",
    group: "layout",
    options: [
      { label: "Theme default", value: "theme" },
      { label: "Square", value: "square" },
      { label: "Portrait (4:5)", value: "portrait" },
      { label: "Tall (3:4)", value: "tall" },
      { label: "Landscape (4:3)", value: "landscape" },
    ],
    help: "The shape of the picture on every product card, in the product grid, collections and related products.",
  },
  ...WORDING_KEYS.map((key): SettingDescriptor => ({
    id: key,
    type: key.endsWith("Message") ? "textarea" : "text",
    label: WORDING_LABELS[key].label,
    help: WORDING_LABELS[key].help,
    default: DEFAULT_WORDING[key],
    group: WORDING_GROUP,
    max: WORDING_MAX[key],
  })),
  ...socialDescriptors,
];

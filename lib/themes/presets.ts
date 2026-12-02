import type { SectionColorRule, ThemePresetTokens } from "@/lib/themes/types";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * A theme-settings document with a preset's tokens laid over it, for previews. Only the keys the preset names change; every
 * other key and group (brand, pages, social...) stays. This is the same merge the API makes when a preset is applied, so
 * the preview shows what Apply will save.
 */
export function withPresetTokens(theme: Record<string, unknown> | null | undefined, tokens: ThemePresetTokens): Record<string, unknown> {
  const doc = theme ?? { schemaVersion: 1, settings: {} };
  const settings = isRecord(doc.settings) ? doc.settings : {};
  const next: Record<string, unknown> = { ...settings };
  for (const [group, values] of Object.entries(tokens)) {
    const current = isRecord(settings[group]) ? settings[group] : {};
    next[group] = { ...current, ...values };
  }
  return { ...doc, settings: next };
}

/** Every section node of a document, whatever the nesting. */
function* nodesOf(doc: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(doc)) for (const v of doc) yield* nodesOf(v);
  else if (isRecord(doc)) {
    if (typeof doc.type === "string" && isRecord(doc.settings)) yield doc;
    for (const v of Object.values(doc)) if (typeof v === "object") yield* nodesOf(v);
  }
}

/**
 * A theme document with a preset's section colours laid over it, for previews: the footer, announcement bar and bands in the
 * preset's colours. A preview starts from the theme's own documents, where every such colour is still the theme's, so each rule
 * applies. (Saving a preset to a store is the API's job: it also keeps colours the merchant chose.)
 */
export function withSectionColors<T>(doc: T, docKind: SectionColorRule["doc"], rules: SectionColorRule[]): T {
  const mine = rules.filter((r) => r.doc === docKind);
  if (!doc || mine.length === 0) return doc;
  const next = structuredClone(doc);
  for (const node of nodesOf(next))
    for (const r of mine) if (node.type === r.type && typeof (node.settings as Record<string, unknown>)[r.key] === "string") (node.settings as Record<string, unknown>)[r.key] = r.value;
  return next;
}

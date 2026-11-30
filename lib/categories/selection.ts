/**
 * The categories chosen for one product, as the form edits them (pure, no React). `ids` keeps the order they were chosen in;
 * `primaryId` is the main category and is always one of them (or null when none is chosen).
 */
export type Selection = { ids: string[]; primaryId: string | null };

export const MAX_SELECTED = 50;
export const EMPTY_SELECTION: Selection = { ids: [], primaryId: null };

/** Adds a category. The first one chosen becomes the main one. A repeat, or one past the limit, changes nothing. */
export function addCategory(s: Selection, id: string): Selection {
  if (s.ids.includes(id) || s.ids.length >= MAX_SELECTED) return s;
  return { ids: [...s.ids, id], primaryId: s.primaryId ?? id };
}

/** Removes a category. If it was the main one, the first of the others takes over (or none is left). */
export function removeCategory(s: Selection, id: string): Selection {
  if (!s.ids.includes(id)) return s;
  const ids = s.ids.filter((x) => x !== id);
  return { ids, primaryId: s.primaryId === id ? (ids[0] ?? null) : s.primaryId };
}

export const toggleCategory = (s: Selection, id: string): Selection => (s.ids.includes(id) ? removeCategory(s, id) : addCategory(s, id));

/** Makes one of the chosen categories the main one. Anything else changes nothing. */
export function makeMain(s: Selection, id: string): Selection {
  return s.ids.includes(id) && s.primaryId !== id ? { ...s, primaryId: id } : s;
}

/** Main category first, then the rest in the order they were chosen: how the chips are listed and what is sent to the API. */
export function orderedIds(s: Selection): string[] {
  return s.primaryId ? [s.primaryId, ...s.ids.filter((x) => x !== s.primaryId)] : [...s.ids];
}

/** Same categories and the same main one (the order they were chosen in does not matter). */
export function sameSelection(a: Selection, b: Selection): boolean {
  if (a.primaryId !== b.primaryId || a.ids.length !== b.ids.length) return false;
  const set = new Set(a.ids);
  return b.ids.every((id) => set.has(id));
}

/** From what the API returns for a product (any order): the main category first. */
export function selectionFromAssigned(assigned: { id: string; isPrimary: boolean }[]): Selection {
  const main = assigned.find((a) => a.isPrimary)?.id ?? null;
  const ids = [...(main ? [main] : []), ...assigned.filter((a) => a.id !== main).map((a) => a.id)];
  return { ids, primaryId: main ?? ids[0] ?? null };
}

/** The request for `PUT /products/:id/categories`. */
export function toCategoriesPayload(s: Selection): { categoryIds: string[]; primaryCategoryId: string | null } {
  return { categoryIds: orderedIds(s), primaryCategoryId: s.primaryId };
}

/**
 * Pure helpers for the category selector (the parent choice of the category form; the product form reuses them later).
 * No React, no I/O. The selector has two modes: browsing the tree level by level, and searching by path.
 */

/** What the selector needs to know about a category. A flat list of every category is enough. */
export type PickerCategory = {
  id: string;
  name: string;
  parentId: string | null;
  isActive?: boolean;
  displayOrder?: number;
};

export type PickerNode = { id: string; name: string; isActive: boolean; children: PickerNode[] };

export type PickerRow = { node: PickerNode; level: number; hasChildren: boolean; expanded: boolean };

export type PickerMatch = { id: string; name: string; /** Full path, top level first: "Electronics › Mobiles › Android". */ label: string; /** The path without the category itself ("Electronics › Mobiles"), empty for a top-level category. */ context: string; isActive: boolean };

export const PATH_SEPARATOR = " › ";

const bySiblingOrder = (a: PickerCategory, b: PickerCategory) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1);

/**
 * The tree of every category not in `excluded`, siblings by display order then name, any depth. A category whose parent is
 * missing is shown at the top, and a category that is part of a loop in bad data is still reachable (it is shown at the top
 * too), so nothing a user could pick ever disappears.
 */
export function buildPickerTree(rows: PickerCategory[], excluded: ReadonlySet<string> = new Set()): PickerNode[] {
  const kept = rows.filter((r) => !excluded.has(r.id));
  const ids = new Set(kept.map((r) => r.id));
  const kids = new Map<string, PickerCategory[]>();
  for (const r of kept) {
    if (r.parentId && ids.has(r.parentId)) {
      const list = kids.get(r.parentId);
      if (list) list.push(r);
      else kids.set(r.parentId, [r]);
    }
  }
  const seen = new Set<string>();
  const make = (r: PickerCategory): PickerNode => {
    seen.add(r.id);
    const children = (kids.get(r.id) ?? [])
      .filter((c) => !seen.has(c.id))
      .sort(bySiblingOrder)
      .map(make);
    return { id: r.id, name: r.name, isActive: r.isActive ?? true, children };
  };
  const roots = kept.filter((r) => !r.parentId || !ids.has(r.parentId)).sort(bySiblingOrder);
  const out = roots.map(make);
  // Rows only reachable through a loop: show each as its own top-level entry rather than hiding it.
  for (const r of [...kept].sort(bySiblingOrder)) if (!seen.has(r.id)) out.push(make(r));
  return out;
}

/** The lines to show while browsing: a category's children appear only while it is expanded. */
export function pickerRows(nodes: PickerNode[], expanded: ReadonlySet<string>): PickerRow[] {
  const out: PickerRow[] = [];
  const walk = (list: PickerNode[], level: number) => {
    for (const node of list) {
      const open = expanded.has(node.id);
      out.push({ node, level, hasChildren: node.children.length > 0, expanded: open });
      if (open && node.children.length > 0) walk(node.children, level + 1);
    }
  };
  walk(nodes, 1);
  return out;
}

/** The names from the top-level category down to `id`. Empty when `id` is unknown. Safe on data that contains a loop. */
export function pathNames(rows: PickerCategory[], id: string): string[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const names: string[] = [];
  const seen = new Set<string>();
  for (let cursor = byId.get(id); cursor && !seen.has(cursor.id); cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined) {
    seen.add(cursor.id);
    names.unshift(cursor.name);
  }
  return names;
}

export const pathLabel = (rows: PickerCategory[], id: string): string => pathNames(rows, id).join(PATH_SEPARATOR);

/** The ids above `id`, nearest first (what to expand so the selected category is visible when browsing). */
export function ancestorIds(rows: PickerCategory[], id: string): string[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: string[] = [];
  const seen = new Set<string>([id]);
  for (let parent = byId.get(id)?.parentId; parent && !seen.has(parent); parent = byId.get(parent)?.parentId) {
    out.push(parent);
    seen.add(parent);
  }
  return out;
}

/**
 * Search by path: every word of the query must appear somewhere in the category's full path ("mob andr" finds
 * "Electronics › Mobiles › Android"). Categories in `excluded` are never offered. Results are ordered by path.
 */
export function searchPicker(rows: PickerCategory[], query: string, excluded: ReadonlySet<string> = new Set(), limit = 50): PickerMatch[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const out: PickerMatch[] = [];
  for (const r of rows) {
    if (excluded.has(r.id)) continue;
    const names = pathNames(rows, r.id);
    const label = names.join(PATH_SEPARATOR);
    const haystack = label.toLowerCase();
    if (words.every((w) => haystack.includes(w))) out.push({ id: r.id, name: r.name, label, context: names.slice(0, -1).join(PATH_SEPARATOR), isActive: r.isActive ?? true });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label) || (a.id < b.id ? -1 : 1)).slice(0, limit);
}

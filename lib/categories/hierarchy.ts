export type CategoryNode = { id: string; name: string; parentId: string | null };
export type OrderedCategory<T extends CategoryNode> = T & { level: number; label: string };

const byName = (a: CategoryNode, b: CategoryNode) => a.name.localeCompare(b.name);

/** Top-level rows alphabetically, each followed by its subcategories, as deep as they go. `level` is the real depth (1 = top level). */
export function orderCategories<T extends CategoryNode>(rows: T[]): OrderedCategory<T>[] {
  const ids = new Set(rows.map((r) => r.id));
  const kids = new Map<string, T[]>();
  for (const r of rows) if (r.parentId && ids.has(r.parentId)) kids.set(r.parentId, [...(kids.get(r.parentId) ?? []), r]);
  const out: OrderedCategory<T>[] = [];
  const seen = new Set<string>();
  const walk = (node: T, level: number, label: string) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    out.push({ ...node, level, label });
    for (const c of [...(kids.get(node.id) ?? [])].sort(byName)) walk(c, level + 1, `${label} › ${c.name}`);
  };
  for (const r of rows.filter((x) => !x.parentId || !ids.has(x.parentId)).sort(byName)) walk(r, 1, r.name);
  for (const r of rows) if (!seen.has(r.id)) walk(r, 1, r.name); // unreachable rows (cycles) are still shown
  return out;
}

/** The ids of everything below `id`, at any depth. Safe on data that contains a loop. */
export function descendantIds(rows: CategoryNode[], id: string): Set<string> {
  const kids = new Map<string, string[]>();
  for (const r of rows) if (r.parentId) kids.set(r.parentId, [...(kids.get(r.parentId) ?? []), r.id]);
  const out = new Set<string>();
  const stack = [...(kids.get(id) ?? [])];
  while (stack.length) {
    const next = stack.pop()!;
    if (out.has(next) || next === id) continue;
    out.add(next);
    stack.push(...(kids.get(next) ?? []));
  }
  return out;
}

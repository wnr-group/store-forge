/**
 * Pure helpers for public category navigation (no React, no I/O). The tree comes from the store's public category API and is
 * treated as untrusted: anything malformed is dropped rather than breaking a page. Nothing here knows how many levels a store
 * uses or what its categories are called: the hierarchy is whatever nesting the API returns, at any depth.
 */

/** One visible category of the store, with its visible subcategories. */
export type StorefrontCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_path: string | null;
  /** Active products assigned to this category itself (not to its subcategories). */
  product_count: number;
  children: StorefrontCategory[];
};

/** One step of a breadcrumb trail: a category name and the slug its page is at. */
export type CategoryCrumb = { name: string; slug: string };

const text = (v: unknown): string | null => (typeof v === "string" ? v : null);

/**
 * The tree as the storefront uses it. A node without a usable id, name or slug is dropped together with everything below it (its
 * children could not be placed). A category that appears twice (bad data) is kept only the first time, which also stops a loop.
 * Walked with an explicit stack, so a very deep tree cannot overflow the call stack.
 */
export function normalizeCategoryTree(raw: unknown): StorefrontCategory[] {
  const roots: StorefrontCategory[] = [];
  if (!Array.isArray(raw)) return roots;
  const seen = new Set<string>();
  const stack: { items: unknown[]; into: StorefrontCategory[] }[] = [{ items: raw, into: roots }];
  while (stack.length > 0) {
    const { items, into } = stack.pop()!;
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const id = text(r.id);
      const name = text(r.name);
      const slug = text(r.slug);
      if (!id || !name || !slug || seen.has(id)) continue;
      seen.add(id);
      const node: StorefrontCategory = {
        id,
        name,
        slug,
        description: text(r.description),
        image_path: text(r.image_path),
        product_count: typeof r.product_count === "number" && Number.isFinite(r.product_count) ? r.product_count : 0,
        children: [],
      };
      into.push(node);
      if (Array.isArray(r.children) && r.children.length > 0) stack.push({ items: r.children, into: node.children });
    }
  }
  return roots;
}

/**
 * The categories from the top level down to the one with `slug`, ending with it; null when it is not in the tree (unknown,
 * inactive, below an inactive category, or cut off by the API's row limit). Slugs are unique within a store.
 */
export function findCategoryPath(tree: StorefrontCategory[], slug: string | null | undefined): StorefrontCategory[] | null {
  if (!slug) return null;
  const stack: { node: StorefrontCategory; path: StorefrontCategory[] }[] = tree.map((node) => ({ node, path: [node] }));
  const visited = new Set<string>();
  while (stack.length > 0) {
    const { node, path } = stack.pop()!;
    if (visited.has(node.id)) continue;
    visited.add(node.id);
    if (node.slug === slug) return path;
    for (const child of node.children) stack.push({ node: child, path: [...path, child] });
  }
  return null;
}

export const toCrumbs = (path: readonly StorefrontCategory[]): CategoryCrumb[] => path.map((c) => ({ name: c.name, slug: c.slug }));

/** The address of a category page. `basePath` is "" on a store's own address. */
export const categoryHref = (slug: string, basePath = ""): string => `${basePath}/categories/${encodeURIComponent(slug)}`;

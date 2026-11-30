/**
 * Pure helpers for the category tree of the dashboard (no React, no I/O). The API sends the tree already nested and
 * ordered (display order, then name), so nothing here sorts or filters on its own.
 */

export type CategoryTreeNode = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  imagePath: string | null;
  displayOrder: number;
  isActive: boolean;
  /** 1 for the top of what was asked for (a top-level category, or the focused category). */
  depth: number;
  /** Products in this category (not counting its subcategories). */
  productCount: number;
  childCount: number;
  children: CategoryTreeNode[];
};

/** One line of the visible tree. */
export type VisibleRow = {
  node: CategoryTreeNode;
  level: number;
  /** Position among its siblings (1-based) and how many siblings there are, for assistive technology. */
  posInSet: number;
  setSize: number;
  /** True when a category above it is inactive: it is hidden from shoppers with that branch. */
  hiddenByParent: boolean;
};

/** The rows to show: a category's children only appear while the category is expanded. Unlimited depth. */
export function visibleRows(nodes: CategoryTreeNode[], expanded: ReadonlySet<string>): VisibleRow[] {
  const out: VisibleRow[] = [];
  const walk = (list: CategoryTreeNode[], level: number, hiddenByParent: boolean) => {
    list.forEach((node, i) => {
      out.push({ node, level, posInSet: i + 1, setSize: list.length, hiddenByParent });
      if (node.children.length > 0 && expanded.has(node.id)) walk(node.children, level + 1, hiddenByParent || !node.isActive);
    });
  };
  walk(nodes, 1, false);
  return out;
}

/** The categories to start expanded: the first `levels` levels that have children (default: the top level opens). */
export function defaultExpanded(nodes: CategoryTreeNode[], levels = 1): Set<string> {
  const out = new Set<string>();
  const walk = (list: CategoryTreeNode[], level: number) => {
    for (const n of list) {
      if (n.children.length === 0) continue;
      if (level <= levels) out.add(n.id);
      walk(n.children, level + 1);
    }
  };
  walk(nodes, 1);
  return out;
}

/** Every category that has children (what "Expand all" opens). */
export function allBranchIds(nodes: CategoryTreeNode[]): Set<string> {
  return defaultExpanded(nodes, Number.POSITIVE_INFINITY);
}

/**
 * Keeps the categories in `matches` and the categories above them (so a match is shown in its place in the tree) and
 * drops the rest. `expand` is every kept category that has a kept child, so the path to each match is open.
 * The counts of a kept category are left as the API sent them.
 */
export function pruneToMatches(
  nodes: CategoryTreeNode[],
  matches: ReadonlySet<string>,
): { nodes: CategoryTreeNode[]; expand: Set<string> } {
  const expand = new Set<string>();
  const keep = (list: CategoryTreeNode[]): CategoryTreeNode[] => {
    const out: CategoryTreeNode[] = [];
    for (const n of list) {
      const children = keep(n.children);
      if (matches.has(n.id) || children.length > 0) {
        if (children.length > 0) expand.add(n.id);
        out.push({ ...n, children });
      }
    }
    return out;
  };
  return { nodes: keep(nodes), expand };
}

/** How many categories the tree holds. */
export function countNodes(nodes: CategoryTreeNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countNodes(n.children), 0);
}

/** How many of the categories in the tree are in `ids` (the matches of a search, once the tree is cut down to them). */
export function countMatching(nodes: CategoryTreeNode[], ids: ReadonlySet<string>): number {
  return nodes.reduce((sum, n) => sum + (ids.has(n.id) ? 1 : 0) + countMatching(n.children, ids), 0);
}

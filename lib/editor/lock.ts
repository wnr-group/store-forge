import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";

/**
 * A locked section or element cannot be moved, hidden or removed by accident (its settings can still be edited, and the lock
 * itself can be taken off). Stored on the component as a reserved setting, like its style, so it is saved, published, versioned and
 * restored with the page. A lock on a section protects everything inside it too.
 */
export const LOCKED_SETTING_KEY = "_locked";

export const isLocked = (node: Pick<ComponentNode, "settings"> | undefined | null): boolean => node?.settings?.[LOCKED_SETTING_KEY] === true;

/** True when the node, or a section or element around it, is locked. */
export function isLockedAt(doc: TemplateDocument, nodeId: string): boolean {
  const walk = (node: ComponentNode, id: string, inherited: boolean): boolean | null => {
    const here = inherited || isLocked(node);
    if (id === nodeId) return here;
    for (const childId of node.block_order ?? []) {
      const child = node.blocks?.[childId];
      const found = child ? walk(child, childId, here) : null;
      if (found !== null) return found;
    }
    return null;
  };
  for (const sectionId of doc.order ?? []) {
    const section = doc.sections?.[sectionId];
    const found = section ? walk(section, sectionId, false) : null;
    if (found !== null) return found;
  }
  return false;
}

/** The same subtree with every lock taken off: a duplicate, a paste or a saved template starts unlocked, so it can be moved and removed. */
export function withoutLocks<T extends ComponentNode>(node: T): T {
    const settings = { ...(node.settings ?? {}) };
    delete settings[LOCKED_SETTING_KEY];
    const blocks: Record<string, ComponentNode> = {};
    for (const [id, child] of Object.entries(node.blocks ?? {})) blocks[id] = withoutLocks(child);
    return { ...node, settings, blocks };
}

/** Why something cannot be put into a locked section or element. */
export const LOCKED_TARGET_MESSAGE = "This is locked, so nothing can be added to it. Unlock it first.";

export const LOCKED_MESSAGE = "This is locked. Unlock it first to move, hide or remove it.";

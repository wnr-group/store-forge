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

export const LOCKED_MESSAGE = "This is locked. Unlock it first to move, hide or remove it.";

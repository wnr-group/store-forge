import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import type { ComponentRegistry } from "@/lib/templates/engine/descriptors";
import { canMove, findNode } from "@/lib/templates/engine/tree";
import { isLockedAt, LOCKED_TARGET_MESSAGE } from "@/lib/editor/lock";
import { whyNotInside } from "@/lib/themes/editor/clipboard";

/**
 * Where a dragged section or element lands, worked out in one place for every way of dragging (the sections list and the preview).
 * Pure: it reads the page and says what to do, or why not, in words for the merchant.
 *
 *   before / after   next to `overId`, in the same list as it
 *   into             at the end of `overId` (a section or an element that holds others)
 */
export type Placement = "before" | "after" | "into";

export type DropPlan =
  | { kind: "section"; toIndex: number }
  | { kind: "block"; parentId: string; toIndex: number }
  | { kind: "none"; reason?: string };

/** The node (section or block) a block sits directly in, and the section it belongs to. */
export function parentOf(doc: TemplateDocument, blockId: string): { parentId: string; sectionId: string } | null {
  const search = (node: ComponentNode, id: string, sectionId: string): { parentId: string; sectionId: string } | null => {
    for (const childId of node.block_order ?? []) {
      if (childId === blockId) return { parentId: id, sectionId };
      const child = node.blocks?.[childId];
      const found = child ? search(child, childId, sectionId) : null;
      if (found) return found;
    }
    return null;
  };
  for (const sid of doc.order ?? []) {
    const section = doc.sections?.[sid];
    const found = section ? search(section, sid, sid) : null;
    if (found) return found;
  }
  return null;
}

export function planDrop(doc: TemplateDocument, activeId: string, overId: string, placement: Placement, registry: ComponentRegistry): DropPlan {
  if (activeId === overId) return { kind: "none" };
  const order = doc.order ?? [];

  // A section: placed relative to another section, or to an element inside one (that element's section).
  if (order.includes(activeId)) {
    const target = order.includes(overId) ? overId : parentOf(doc, overId)?.sectionId;
    if (!target || target === activeId) return { kind: "none" };
    const from = order.indexOf(activeId);
    const at = order.indexOf(target);
    const toIndex = placement === "after" ? (from < at ? at : at + 1) : from < at ? at - 1 : at;
    return toIndex === from ? { kind: "none" } : { kind: "section", toIndex };
  }

  // An element: next to another element (in its list), or at the end of a section or element that holds others.
  const moving = findNode(doc, activeId);
  if (!moving || moving.isSection) return { kind: "none" };
  let parentId: string;
  let toIndex: number;
  if (placement === "into" || order.includes(overId)) {
    parentId = overId;
    const holder = findNode(doc, parentId);
    if (!holder) return { kind: "none" };
    toIndex = (holder.node.block_order ?? []).filter((id) => id !== activeId).length;
  } else {
    const over = parentOf(doc, overId);
    if (!over) return { kind: "none" };
    parentId = over.parentId;
    const siblings = (findNode(doc, parentId)?.node.block_order ?? []).filter((id) => id !== activeId);
    const at = siblings.indexOf(overId);
    toIndex = placement === "after" ? at + 1 : at;
  }
  const holder = findNode(doc, parentId);
  if (!holder) return { kind: "none" };
  if (moving.parentId !== parentId) {
    if (isLockedAt(doc, parentId)) return { kind: "none", reason: LOCKED_TARGET_MESSAGE };
    const refusal = whyNotInside(registry, holder.node, holder.isSection, moving.node.type);
    if (refusal) return { kind: "none", reason: refusal };
  }
  const verdict = canMove(doc, activeId, parentId, toIndex, registry);
  if (!verdict.allowed) return { kind: "none", reason: verdict.reason };
  // The same place: nothing to do.
  if (moving.parentId === parentId && (holder.node.block_order ?? []).indexOf(activeId) === toIndex) return { kind: "none" };
  return { kind: "block", parentId, toIndex };
}

export type InsertPlan = { kind: "block"; parentId: string; sectionId: string; toIndex: number } | { kind: "none"; reason?: string };

/**
 * Where a NEW element of `type` lands when it is dropped (or added) next to `overId`: the same places a dragged element may land,
 * with the same rules about what a section or element takes and about locks.
 */
export function planInsert(doc: TemplateDocument, type: string, overId: string, placement: Placement, registry: ComponentRegistry): InsertPlan {
  const order = doc.order ?? [];
  let parentId: string;
  let sectionId: string;
  let toIndex: number;
  if (placement === "into" || order.includes(overId)) {
    const holder = findNode(doc, overId);
    if (!holder) return { kind: "none" };
    parentId = overId;
    sectionId = order.includes(overId) ? overId : (parentOf(doc, overId)?.sectionId ?? overId);
    toIndex = (holder.node.block_order ?? []).length;
  } else {
    const over = parentOf(doc, overId);
    const siblings = over ? (findNode(doc, over.parentId)?.node.block_order ?? []) : [];
    if (!over) return { kind: "none" };
    parentId = over.parentId;
    sectionId = over.sectionId;
    const at = siblings.indexOf(overId);
    toIndex = placement === "after" ? at + 1 : at;
  }
  const holder = findNode(doc, parentId);
  if (!holder) return { kind: "none" };
  if (isLockedAt(doc, parentId)) return { kind: "none", reason: LOCKED_TARGET_MESSAGE };
  const refusal = whyNotInside(registry, holder.node, holder.isSection, type);
  if (refusal) return { kind: "none", reason: refusal };
  return { kind: "block", parentId, sectionId, toIndex };
}

/** The element types that may be added next to `overId` (what the "+" menu offers), the commonest first. */
export function insertableTypes(doc: TemplateDocument, overId: string, placement: Placement, registry: ComponentRegistry): string[] {
  const first = ["heading", "text", "button", "image", "divider", "spacer"];
  const rank = (t: string) => (first.includes(t) ? first.indexOf(t) : first.length);
  return Object.keys(registry.blocks)
    .filter((t) => planInsert(doc, t, overId, placement, registry).kind === "block")
    .sort((a, b) => rank(a) - rank(b));
}

import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import type { ComponentRegistry } from "@/lib/templates/engine/descriptors";
import { addNode, countComponents, findNode, generateId, subtreeDepth } from "@/lib/templates/engine/tree";
import { LIMITS } from "@/lib/templates/limits";
import { isLockedAt, LOCKED_TARGET_MESSAGE, withoutLocks } from "@/lib/editor/lock";

/**
 * Copy and paste of a section or a block. Plain data and pure functions (no React): the copy is a detached clone, a paste gives the
 * whole subtree fresh ids, and it refuses, with a reason in words, anything the validator would refuse (what a section accepts, how
 * many children it may have, the depth and the size limits), so a paste can never leave a draft that cannot be saved.
 */

/**
 * Why a block cannot go inside `parent` (a section or a block), or null when it can. A section that lists no accepted blocks takes
 * none: that is what the editor offers in "Add block", so a drag or a paste follows the same rule.
 */
export function whyNotInside(registry: ComponentRegistry, parent: ComponentNode, parentIsSection: boolean, childType: string): string | null {
  const def = parentIsSection ? registry.sections[parent.type] : registry.blocks[parent.type];
  if (!(def?.accepts ?? []).includes(childType)) return `This ${def?.name?.toLowerCase() ?? "section"} does not take a ${registry.blocks[childType]?.name?.toLowerCase() ?? childType}.`;
  if (def?.maxChildren !== undefined && (parent.block_order ?? []).length >= def.maxChildren) return `This ${def.name.toLowerCase()} already has its ${def.maxChildren} elements.`;
  return null;
}

export type Clip = { kind: "section" | "block"; node: ComponentNode };

export type PasteResult = { ok: true; doc: TemplateDocument; id: string } | { ok: false; reason: string };

/** A detached copy of a section or block (with everything inside it), or null when the id is not in the document. */
export function copyNode(doc: TemplateDocument, nodeId: string): Clip | null {
  const loc = findNode(doc, nodeId);
  return loc ? { kind: loc.isSection ? "section" : "block", node: withoutLocks(JSON.parse(JSON.stringify(loc.node)) as ComponentNode) } : null;
}

function usedIds(doc: TemplateDocument): Set<string> {
  const used = new Set<string>();
  const walk = (node: ComponentNode) => {
    for (const id of node.block_order ?? []) {
      used.add(id);
      const child = node.blocks?.[id];
      if (child) walk(child);
    }
  };
  for (const id of doc.order ?? []) {
    used.add(id);
    const section = doc.sections?.[id];
    if (section) walk(section);
  }
  return used;
}

/** The same subtree under new ids, so pasting never collides with what is already in the document. */
function withFreshIds(node: ComponentNode, used: Set<string>): ComponentNode {
  const blocks: Record<string, ComponentNode> = {};
  const order: string[] = [];
  for (const oldId of node.block_order ?? []) {
    const child = node.blocks?.[oldId];
    if (!child) continue;
    let id = generateId("blk");
    while (used.has(id)) id = generateId("blk");
    used.add(id);
    blocks[id] = withFreshIds(child, used);
    order.push(id);
  }
  return withoutLocks({ ...node, settings: JSON.parse(JSON.stringify(node.settings ?? {})), blocks, block_order: order });
}

const sizeOf = (node: ComponentNode): number => 1 + (node.block_order ?? []).reduce((n, id) => n + (node.blocks?.[id] ? sizeOf(node.blocks[id]) : 0), 0);

/**
 * Pastes a copy. A section goes to the page's root (after `index`, or at the end); a block goes into `targetId`, a section or
 * a block that accepts its type.
 */
export function pasteNode(doc: TemplateDocument, clip: Clip, targetId: string | null, registry: ComponentRegistry, index?: number): PasteResult {
  const size = sizeOf(clip.node);
  if (countComponents(doc) + size > LIMITS.maxComponentsPerTemplate) return { ok: false, reason: `This page would have more than ${LIMITS.maxComponentsPerTemplate} elements.` };
  const fresh = withFreshIds(clip.node, usedIds(doc));
  try {
    if (clip.kind === "section") {
      if (!registry.sections[clip.node.type]) return { ok: false, reason: "This page does not have that kind of section." };
      const added = addNode(doc, null, fresh, index);
      return { ok: true, doc: added.doc, id: added.id };
    }
    const target = targetId ? findNode(doc, targetId) : null;
    if (!target) return { ok: false, reason: "Select a section to paste into." };
    if (isLockedAt(doc, targetId!)) return { ok: false, reason: LOCKED_TARGET_MESSAGE };
    const refusal = whyNotInside(registry, target.node, target.isSection, clip.node.type);
    if (refusal) return { ok: false, reason: refusal };
    if (target.depth + 1 + subtreeDepth(clip.node) > LIMITS.maxBlockDepth) return { ok: false, reason: "That is nested too deeply here." };
    const section = target.isSection ? target : findNode(doc, rootSectionId(doc, targetId!) ?? "");
    if (section && sizeOf(section.node) - 1 + size > LIMITS.maxBlocksPerSection) return { ok: false, reason: `A section can hold up to ${LIMITS.maxBlocksPerSection} elements.` };
    const added = addNode(doc, targetId, fresh, index);
    return { ok: true, doc: added.doc, id: added.id };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message.replace(/^Cannot [a-z ]+: /, "") : "That could not be pasted here." };
  }
}

/** The section a node sits in. */
function rootSectionId(doc: TemplateDocument, nodeId: string): string | null {
  for (const id of doc.order ?? []) {
    if (id === nodeId) return id;
    const section = doc.sections?.[id];
    if (section && contains(section, nodeId)) return id;
  }
  return null;
}
const contains = (node: ComponentNode, id: string): boolean => (node.block_order ?? []).some((c) => c === id || (node.blocks?.[c] ? contains(node.blocks[c], id) : false));

/** A small store the editor reads with `useSyncExternalStore`: one value that outlives the page being edited. */
function slot<T>() {
  let current: T | null = null;
  const listeners = new Set<() => void>();
  return {
    get: (): T | null => current,
    set: (value: T | null) => {
      current = value;
      listeners.forEach((l) => l());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** What was last copied in the editor (a section or an element), kept for the whole session so it can be pasted on another page. */
export const clipboard = slot<Clip>();

/** The style (`_style`) last copied from an element, to paste onto another. */
export const styleClipboard = slot<Record<string, unknown>>();

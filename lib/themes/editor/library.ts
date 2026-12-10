import type { ComponentNode } from "@/lib/templates/document";
import type { Clip } from "./clipboard";

/**
 * A merchant's saved sections and elements ("templates") for this store, kept in the browser they are saved in. A saved item is the
 * same copy the clipboard holds, so inserting one is a paste with fresh ids and the same checks. Nothing here touches the store's
 * data: a reload, another browser or a cleared cache simply starts with an empty library, and the editor works without it.
 */
export type SavedItem = { id: string; name: string; kind: Clip["kind"]; node: ComponentNode; savedAt: number };

export const LIBRARY_LIMIT = 30;
const MAX_ITEM_CHARS = 60_000;
const keyOf = (store: string) => `storeforge.editor.library.${store}`;

const isItem = (v: unknown): v is SavedItem => {
  if (!v || typeof v !== "object") return false;
  const i = v as Record<string, unknown>;
  const n = i.node as Record<string, unknown> | undefined;
  return typeof i.id === "string" && typeof i.name === "string" && (i.kind === "section" || i.kind === "block") && !!n && typeof n.type === "string" && typeof n.settings === "object";
};

export function readLibrary(store: string): SavedItem[] {
  try {
    const raw = window.localStorage.getItem(keyOf(store));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isItem).slice(0, LIBRARY_LIMIT) : [];
  } catch {
    return [];
  }
}

function write(store: string, items: SavedItem[]): boolean {
  try {
    window.localStorage.setItem(keyOf(store), JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

/** Saves a copy under a name. Returns the new list, or a reason it could not be saved. */
export function saveToLibrary(store: string, name: string, clip: Clip): { items: SavedItem[] } | { reason: string } {
  const label = name.trim().slice(0, 60) || (clip.kind === "section" ? "Saved section" : "Saved element");
  if (JSON.stringify(clip.node).length > MAX_ITEM_CHARS) return { reason: "This is too large to save as a template." };
  const current = readLibrary(store);
  if (current.length >= LIBRARY_LIMIT) return { reason: `You can keep up to ${LIBRARY_LIMIT} saved templates. Remove one first.` };
  const item: SavedItem = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: label, kind: clip.kind, node: JSON.parse(JSON.stringify(clip.node)) as ComponentNode, savedAt: Date.now() };
  const items = [item, ...current];
  return write(store, items) ? { items } : { reason: "Your browser would not keep it (its storage is full or switched off)." };
}

export function removeFromLibrary(store: string, id: string): SavedItem[] {
  const items = readLibrary(store).filter((i) => i.id !== id);
  write(store, items);
  return items;
}

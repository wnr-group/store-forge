/** Input types the browser lets you type into (and so undo by itself). Every other input (checkbox, radio, range, colour...) has no text to undo. */
const TEXT_INPUT_TYPES = new Set(["", "text", "search", "email", "url", "tel", "password", "number", "date", "datetime-local", "month", "time", "week"]);

/** A place where the browser's own Ctrl+Z edits typed text, so the editor's undo must stay out of the way. */
export function isTextEntry(el: unknown): boolean {
  if (!el || typeof el !== "object") return false;
  const node = el as { isContentEditable?: boolean; tagName?: string; type?: string; readOnly?: boolean; disabled?: boolean };
  if (node.isContentEditable) return true;
  const tag = typeof node.tagName === "string" ? node.tagName.toLowerCase() : "";
  if (tag === "textarea") return !node.readOnly && !node.disabled;
  if (tag === "input") return TEXT_INPUT_TYPES.has((node.type ?? "").toLowerCase()) && !node.readOnly && !node.disabled;
  return false;
}

type Keys = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y redo. Anything else is not a history shortcut. */
export function historyShortcut(e: Keys): "undo" | "redo" | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (k === "z") return e.shiftKey ? "redo" : "undo";
  if (k === "y" && !e.shiftKey) return "redo";
  return null;
}

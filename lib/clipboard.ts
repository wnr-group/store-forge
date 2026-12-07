/**
 * Copying text from a button. `navigator.clipboard` only exists on secure pages (HTTPS or localhost), and it can also be refused by the
 * browser (no permission, or the page is not focused). A store's address is often opened over plain http while setting it up, so
 * copying falls back to the older selection-based way, which works everywhere. Returns whether the text was copied.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard && (typeof window === "undefined" || window.isSecureContext !== false)) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Refused or unavailable: try the fallback below.
    }
  }
  return copyBySelection(text);
}

/** Puts the text in an off-screen field, selects it and runs the browser's copy command. */
function copyBySelection(text: string): boolean {
  if (typeof document === "undefined") return false;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.setAttribute("aria-hidden", "true");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "-9999px";
  field.style.opacity = "0";
  // A dialog keeps keyboard focus inside itself, so the field goes inside the open dialog (when there is one) to be allowed to take it.
  const active = document.activeElement as HTMLElement | null;
  const host = active?.closest?.('[role="dialog"], [role="alertdialog"]') ?? document.body;
  host.appendChild(field);
  const selection = document.getSelection();
  const saved = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  let copied = false;
  try {
    field.focus({ preventScroll: true });
    field.select();
    field.setSelectionRange(0, text.length);
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    field.remove();
    if (saved && selection) {
      selection.removeAllRanges();
      selection.addRange(saved);
    }
    active?.focus?.({ preventScroll: true });
  }
  return copied;
}

/** A store address as the person would paste it: a path such as `/s/my-store` gets this site's address in front of it. */
export function absoluteUrl(url: string): string {
  if (url.startsWith("/") && !url.startsWith("//") && typeof window !== "undefined") return `${window.location.origin}${url}`;
  return url;
}

import type { RestoreResult, ThemeKind } from "@/lib/themes/types";

/**
 * Restoring an old theme version loads it into the draft. These are the decisions around that call, kept apart from the screens so they
 * can be tested: what an error from the API means for the person, the page revisions the restore is checked against, and the message
 * shown once it worked.
 */

export type RestoreOutcome =
  /** The draft has changes that are not published; restoring replaces them (a backup is kept), so the person must say yes. */
  | { kind: "replace-drafts"; pages: ThemeKind[] }
  /** A page changed since the editor loaded it: reload before restoring. */
  | { kind: "conflict" }
  | { kind: "failed"; message: string };

/** Reads an error thrown by the restore action (an `ActionError`, recognised by its code so this stays free of the client modules). */
export function restoreOutcome(error: unknown): RestoreOutcome {
  const e = error as { message?: unknown; code?: unknown; fieldErrors?: unknown } | null;
  if (e && e.code === "DRAFTS_WOULD_BE_REPLACED") {
    const fields = e.fieldErrors && typeof e.fieldErrors === "object" ? Object.keys(e.fieldErrors as Record<string, string>) : [];
    return { kind: "replace-drafts", pages: fields as ThemeKind[] };
  }
  if (e && e.code === "REVISION_CONFLICT") return { kind: "conflict" };
  return { kind: "failed", message: e && typeof e.message === "string" && e.code !== undefined ? e.message : "Could not restore that version." };
}

/** The revision of every real page the editor holds (the pages made up for previews have none), to send with the restore. */
export function revisionsOf(docs: Record<string, { revision: number }>, isVirtual: (id: string) => boolean): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, doc] of Object.entries(docs)) if (!isVirtual(id)) out[id] = doc.revision;
  return out;
}

/** What to tell the person after a restore: it is a draft, not live. Adds the backups that were kept and the pictures that can no longer be found. */
export function restoredNotice(versionNumber: number, result: Pick<RestoreResult, "draftsBackedUp" | "warnings">): { title: string; description?: string } {
  const parts: string[] = [];
  if (result.draftsBackedUp > 0) parts.push(`Your unpublished changes were saved as a backup (${result.draftsBackedUp} ${result.draftsBackedUp === 1 ? "page" : "pages"}).`);
  const missing = result.warnings.filter((w) => w.type === "missing_image").length;
  if (missing > 0) parts.push(`${missing} ${missing === 1 ? "picture" : "pictures"} in it can no longer be found and will not show.`);
  return { title: `Version ${versionNumber} is loaded as a draft. Publish to make it live.`, description: parts.length ? parts.join(" ") : undefined };
}

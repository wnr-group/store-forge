"use client";

import { Eye, History, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { kindName, timeAgo } from "@/lib/themes/editor/deployment";
import { restoreOutcome } from "@/lib/themes/editor/restore";
import { useReleases, useRestoreRelease } from "@/lib/themes/queries";
import type { PreviewStoreData, RestoreResult, ThemeKind, ThemeRelease } from "@/lib/themes/types";
import { ReleasePreviewDialog } from "./release-preview-dialog";

const exact = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

type Props = {
  open: boolean;
  onClose: () => void;
  canManage: boolean;
  /** The store's data and the product and collection the editor previews with, so an old version is drawn like the editor draws the draft. */
  data: PreviewStoreData;
  productResource?: Record<string, unknown>;
  collectionResource?: Record<string, unknown>;
  /** Whether the editor holds edits that are not saved yet (they are saved first, so a restore can offer to keep them as a backup). */
  hasUnsavedChanges: boolean;
  /**
   * Saves what is typed so far and returns the revision of each page, or null when saving failed (the editor says why). Restoring
   * then sees exactly what the editor sees, and nothing typed is lost.
   */
  prepareRestore: () => Promise<{ revisions: Record<string, number> } | null>;
  /** Called after a version is loaded into the draft, so the editor can show it. */
  onRestored: (result: RestoreResult, release: ThemeRelease) => void;
};

const publisherName = (r: ThemeRelease) => r.publishedBy?.name || r.publishedBy?.email || (r.publishedBy ? "A team member" : "Unknown");

/**
 * The whole theme's publishing history. Every publish is a numbered version that never changes. A version can be previewed, or
 * loaded into the draft (the live store does not change until the theme is published, which makes a new version).
 */
export function VersionsSheet({ open, onClose, canManage, data, productResource, collectionResource, hasUnsavedChanges, prepareRestore, onRestored }: Props) {
  const releases = useReleases(open);
  const restore = useRestoreRelease();
  const [previewing, setPreviewing] = useState<ThemeRelease | null>(null);
  const [target, setTarget] = useState<ThemeRelease | null>(null);
  /** The pages whose unpublished drafts the restore would replace, once the server said so. */
  const [replacing, setReplacing] = useState<ThemeKind[] | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) {
      setReplacing(null);
      setConfirmed(false);
    }
  }, [target]);

  const live = releases.data?.find((r) => r.isLive);

  const doRestore = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const prepared = await prepareRestore();
      if (!prepared) return;
      const result = await restore.mutateAsync({ id: target.id, confirmReplaceDrafts: confirmed ? true : undefined, expectedRevisions: prepared.revisions });
      const release = target;
      setTarget(null);
      setPreviewing(null);
      onRestored(result, release);
    } catch (error) {
      const outcome = restoreOutcome(error);
      if (outcome.kind === "replace-drafts") {
        setReplacing(outcome.pages);
        setConfirmed(false);
      } else if (outcome.kind === "conflict") {
        toast.error("Someone else changed this design. Close this window, reload the editor and try again.");
      } else {
        toast.error(outcome.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2"><History className="size-4" aria-hidden /> Version history</SheetTitle>
            <SheetDescription>
              Every time you publish, your whole theme is saved as a numbered version that never changes. Preview any version, or load it into your editor as a draft. Nothing changes on your store until you publish.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {releases.isLoading ? (
              <div className="space-y-2"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>
            ) : releases.isError ? (
              <Alert variant="destructive"><AlertDescription>The history could not be loaded.</AlertDescription></Alert>
            ) : releases.data && releases.data.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Nothing published yet. Publish your theme and its versions will be listed here.</p>
            ) : (
              <ol className="space-y-2">
                {releases.data?.map((r) => (
                  <li key={r.id} className={r.isLive ? "rounded-md border border-emerald-500/40 bg-emerald-500/5 p-3" : "rounded-md border bg-card p-3"}>
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          Version {r.releaseNumber}
                          {r.isLive ? (
                            <Badge variant="outline" className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><span className="size-1.5 rounded-full bg-emerald-500" aria-hidden /> Live</Badge>
                          ) : null}
                          {r.restoredFrom ? <Badge variant="outline">Restored from v{r.restoredFrom.releaseNumber}</Badge> : null}
                          {r.source === "migration" ? <Badge variant="outline">Earlier history</Badge> : null}
                        </p>
                        <p className="text-xs text-muted-foreground" title={exact.format(new Date(r.publishedAt))}>
                          {exact.format(new Date(r.publishedAt))} · {timeAgo(r.publishedAt)}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          By {publisherName(r)} · {r.changedPages === r.pageCount ? `${r.pageCount} pages` : `${r.changedPages} of ${r.pageCount} pages changed`}
                          {r.label ? ` · ${r.label}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setPreviewing(r)}><Eye aria-hidden /> Preview</Button>
                        {canManage && !r.isLive ? (
                          <Button size="sm" variant="outline" onClick={() => setTarget(r)}><RotateCcw aria-hidden /> Restore</Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <ReleasePreviewDialog
        release={previewing}
        onClose={() => setPreviewing(null)}
        data={data}
        productResource={productResource}
        collectionResource={collectionResource}
        onRestore={canManage ? (r) => { setPreviewing(null); setTarget(r); } : undefined}
      />

      <AlertDialog open={target !== null} onOpenChange={(o) => { if (!o && !busy) setTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore version {target?.releaseNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              Version {target?.releaseNumber}{target ? ` (${exact.format(new Date(target.publishedAt))})` : ""} will be loaded into your editor as a draft, and it becomes your active theme once you publish it. Your live store does not change until then.
              {live ? ` Your current live version (version ${live.releaseNumber}) stays in the history, and publishing creates a new version instead of replacing anything.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {replacing ? (
            <Alert variant="destructive">
              <AlertTitle>This replaces changes you have not published</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{replacing.map((k) => kindName(k)).join(", ")} {replacing.length === 1 ? "has" : "have"} unpublished changes. They will be replaced by the version you restore. A backup of each is kept.</p>
                <div className="flex items-center gap-2">
                  <Checkbox id="confirm-replace" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} />
                  <Label htmlFor="confirm-replace" className="text-sm font-normal">Replace my unpublished changes</Label>
                </div>
              </AlertDescription>
            </Alert>
          ) : hasUnsavedChanges ? (
            <p className="text-sm text-muted-foreground">Your recent edits are saved first, so nothing you typed is lost.</p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button disabled={busy || (replacing !== null && !confirmed)} onClick={() => void doRestore()}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />} {replacing ? "Replace and restore" : "Restore to draft"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

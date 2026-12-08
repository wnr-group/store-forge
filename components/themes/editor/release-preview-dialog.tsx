"use client";

import { Eye, Monitor, RotateCcw, Smartphone, Tablet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { TemplateDocument } from "@/lib/templates/document";
import { useReleasePreview } from "@/lib/themes/queries";
import type { PreviewStoreData, ThemeKind, ThemeRelease } from "@/lib/themes/types";
import { cn } from "@/lib/utils";
import { NavigablePreview } from "@/components/themes/preview-pages";
import type { Device } from "@/components/themes/theme-frame";

const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const PAGE_TABS: { kind: ThemeKind; label: string }[] = [
  { kind: "index", label: "Home" },
  { kind: "product", label: "Product" },
  { kind: "collection", label: "Collection" },
];

const DEVICES: { id: Device; label: string; icon: typeof Monitor }[] = [
  { id: "desktop", label: "Desktop", icon: Monitor },
  { id: "tablet", label: "Tablet", icon: Tablet },
  { id: "mobile", label: "Mobile", icon: Smartphone },
];

/**
 * An old version of the theme drawn with the storefront's own renderer, read-only: it is read from the saved version, so it never
 * touches the live store or the draft. The store's real products fill it in, as they do in the editor.
 */
export function ReleasePreviewDialog({
  release,
  onClose,
  data,
  productResource,
  collectionResource,
  onRestore,
}: {
  release: ThemeRelease | null;
  onClose: () => void;
  data: PreviewStoreData;
  productResource?: Record<string, unknown>;
  collectionResource?: Record<string, unknown>;
  /** Offered only to people who can restore; absent for read-only members and for the live version. */
  onRestore?: (release: ThemeRelease) => void;
}) {
  const preview = useReleasePreview(release?.id ?? null);
  const [kind, setKind] = useState<ThemeKind>("index");
  const [device, setDevice] = useState<Device>("desktop");

  // Each version opens on its home page.
  useEffect(() => {
    setKind("index");
  }, [release?.id]);

  const pages = useMemo(() => preview.data?.pages ?? [], [preview.data]);
  const tabs = PAGE_TABS.filter((t) => pages.some((p) => p.kind === t.kind));
  const page = pages.find((p) => p.kind === kind) ?? pages.find((p) => p.kind === "index") ?? pages[0];
  const groups = useMemo(
    () => ({
      header: (preview.data?.groups.header as unknown as TemplateDocument) ?? null,
      footer: (preview.data?.groups.footer as unknown as TemplateDocument) ?? null,
      announcement: (preview.data?.groups.announcement as unknown as TemplateDocument) ?? null,
    }),
    [preview.data],
  );
  const resource = page?.kind === "product" ? productResource : page?.kind === "collection" ? collectionResource : undefined;
  // The page picked in the tabs is where the preview starts; a click on a link goes on from there.
  const docs = useMemo(() => {
    const of = (k: ThemeKind) => pages.find((p) => p.kind === k)?.document as unknown as TemplateDocument | undefined;
    return { index: of("index"), product: of("product"), collection: of("collection") };
  }, [pages]);
  const start = useMemo(() => (page ? { document: page.document as unknown as TemplateDocument, resource, label: PAGE_TABS.find((t) => t.kind === page.kind)?.label ?? "Page" } : undefined), [page, resource]);

  return (
    <Dialog open={release !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-3 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <Eye className="size-4" aria-hidden /> Version {release?.releaseNumber}
            {release?.isLive ? <Badge variant="secondary">Live</Badge> : null}
          </DialogTitle>
          <DialogDescription>
            {release ? `Published ${when.format(new Date(release.publishedAt))}${release.publishedBy ? ` by ${release.publishedBy.name ?? release.publishedBy.email ?? "a team member"}` : ""}. ` : ""}
            This is a preview of the saved version. Your live store and your draft are not affected.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center rounded-lg border bg-background p-0.5" role="group" aria-label="Page">
            {tabs.map((t) => (
              <button key={t.kind} type="button" aria-pressed={page?.kind === t.kind} onClick={() => setKind(t.kind)} className={cn("h-7 rounded-md px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", page?.kind === t.kind ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-lg border bg-background p-0.5" role="group" aria-label="Preview size">
            {DEVICES.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-label={label} title={label} aria-pressed={device === id} onClick={() => setDevice(id)} className={cn("flex h-7 items-center rounded-md px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", device === id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <Icon className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-muted/30">
          {preview.isLoading ? (
            <Skeleton className="h-[60dvh] w-full" />
          ) : preview.isError || !page ? (
            <Alert variant="destructive" className="m-3">
              <AlertDescription>This version could not be loaded for preview.</AlertDescription>
            </Alert>
          ) : (
            <NavigablePreview key={`${release?.id}:${page.kind}`} docs={docs} start={start} theme={preview.data?.theme ?? null} groups={groups} data={data} device={device} />
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {release && onRestore && !release.isLive ? (
            <Button onClick={() => onRestore(release)}><RotateCcw aria-hidden /> Restore this version</Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

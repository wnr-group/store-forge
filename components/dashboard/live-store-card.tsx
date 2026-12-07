import Link from "next/link";
import { ExternalLink, Palette } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/app";
import { LOOK_LABELS, lookThemeName, type LookId } from "@/lib/templates/looks";
import { deploymentFromTemplates, pendingFromTemplates, timeAgo } from "@/lib/themes/editor/deployment";
import type { PreviewStoreData, TemplateSummary } from "@/lib/themes/types";
import { cn } from "@/lib/utils";
import { LiveStorePreview, type LivePreviewDesign } from "./live-store-preview";

const exact = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * What shoppers get right now, for the first screen of the dashboard: the store's address, which theme is published, at which
 * version of the home page, when it went live and whether newer changes are still drafts. The same facts as the status card on
 * the Themes page, read from the publication state of each page.
 */
export function LiveStoreCard({
  host,
  url,
  templates,
  published,
  canManage,
  design,
  data,
}: {
  host: string;
  url: string | null;
  templates: TemplateSummary[] | null;
  /** The published home page: its version and the look it is drawn in. Null when nothing is published (or it could not be read). */
  published: { versionNumber: number; look: LookId; /** What the number counts: the whole theme (version history) or, from an older API, the home page. */ scope: "theme" | "home" } | null;
  canManage: boolean;
  /** The published design drawn in the preview frame, and the store data it is drawn with. */
  design: LivePreviewDesign | null;
  data: PreviewStoreData | null;
}) {
  const live = templates ? deploymentFromTemplates(templates) : null;
  const pending = templates ? pendingFromTemplates(templates) : [];
  const themeName = live && published ? (lookThemeName(published.look) ?? "Standard theme") : null;

  return (
    <section aria-labelledby="live-store" className="mb-6 flex flex-col gap-4 rounded-lg border bg-card p-4 md:flex-row md:gap-5">
      <LiveStorePreview host={host} design={live ? design : null} data={data} />
      <div className="min-w-0 flex-1">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="live-store" className="text-sm font-semibold">Live store</h2>
            {live ? (
              <Badge variant="outline" className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden /> Live
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1.5"><span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden /> Not published</Badge>
            )}
            {live && pending.length > 0 ? (
              <Badge variant="secondary" className="gap-1.5"><span className="size-1.5 rounded-full bg-amber-500" aria-hidden /> {pending.length} {pending.length === 1 ? "change" : "changes"} not published</Badge>
            ) : null}
          </div>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="block truncate font-mono text-[13px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" title={url}>{host}</a>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {url && live ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Visit store <ExternalLink aria-hidden /></a>
          ) : null}
          {canManage ? (
            <Link href={pending.length > 0 ? ROUTES.themeEditor : ROUTES.templates} className={cn(buttonVariants({ size: "sm" }))}>
              <Palette aria-hidden /> {pending.length > 0 ? "Review and publish" : live ? "Open themes" : "Choose a theme"}
            </Link>
          ) : null}
        </div>
      </div>

      <dl className="mt-3.5 grid gap-4 border-t pt-3.5 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Published theme</dt>
          <dd className="mt-1">
            {themeName && published ? (
              <>
                <span className="font-medium">{themeName}</span>
                <span className="block text-xs text-muted-foreground">{LOOK_LABELS[published.look].split(" (")[0]} look</span>
              </>
            ) : (
              <span className="text-muted-foreground">None yet. Your store shows its built-in design.</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Published version</dt>
          <dd className="mt-1">
            {published ? (
              <>
                <span className="font-medium">v{published.versionNumber}</span>
                <span className="block text-xs text-muted-foreground">{published.scope === "theme" ? "Whole theme" : "Home page"}</span>
              </>
            ) : (
              <span className="text-muted-foreground">-</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Last published</dt>
          <dd className="mt-1">
            {live ? (
              <>
                {timeAgo(live.publishedAt)}
                <span className="block text-xs text-muted-foreground">{exact.format(new Date(live.publishedAt))}</span>
              </>
            ) : (
              <span className="text-muted-foreground">Never</span>
            )}
          </dd>
        </div>
      </dl>
      </div>
    </section>
  );
}

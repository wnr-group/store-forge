import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ROUTES } from "@/config/app";
import { storefrontHost, storefrontUrl } from "@/lib/tenant/host";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { LiveStoreCard } from "@/components/dashboard/live-store-card";
import { hasStoreFeatures } from "@/lib/billing/features";
import { getMyEntitlements } from "@/services/billing.service";
import { canManageStore, canViewOrders } from "@/lib/auth/permissions";
import { lookOf } from "@/lib/templates/engine/theme-style";
import { requireWorkspace } from "@/lib/tenant/context";
import { getAnalytics } from "@/services/analytics.service";
import { getPublishedDesign } from "@/services/storefront.service";
import { getPreviewStoreData, getReleases, listTemplates } from "@/services/theme.service";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage() {
  const { user, active, store } = await requireWorkspace();
  if (!store) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No store yet</CardTitle>
          <CardDescription>This workspace does not have a store.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  // The same answer the menu uses (one request-wide lookup). A plan that does not run a store yet, the Free plan or a lapsed subscription,
  // gets the getting-started overview: nothing here would have anything to show, and the analytics calls would only be refused.
  const plan = await getMyEntitlements().catch(() => null);
  if (!hasStoreFeatures(plan)) {
    const fullName = (user.user_metadata?.full_name as string | undefined)?.trim() ?? "";
    return (
      <GettingStarted
        firstName={fullName.split(/\s+/)[0] ?? ""}
        storeName={store.name}
        host={storefrontUrl(store.slug, root, active.tenant.publicId) ? storefrontHost(store.slug, root, active.tenant.publicId) : null}
        plan={plan}
        isOwner={active.role === "owner"}
      />
    );
  }
  const showAnalytics = canViewOrders(active);
  const data = showAnalytics ? await getAnalytics(30) : null;
  // Without a wildcard root domain (a single Vercel address) the store is served under /s/{slug}: the same fallback the Themes page uses.
  const storeUrl = storefrontUrl(store.slug, root, active.tenant.publicId) ?? `/s/${store.slug}`;
  // What is live (the published design, never the draft). A failure here only hides the details; it never breaks the overview.
  const [templates, design, previewData, releases] = await Promise.all([listTemplates().catch(() => null), getPublishedDesign(store.slug).catch(() => null), getPreviewStoreData().catch(() => null), getReleases().catch(() => null)]);
  // The version of the whole theme that is live (the newest). An API without version history falls back to the home page's own version.
  const liveRelease = releases?.find((r) => r.isLive) ?? null;
  const published = design ? { versionNumber: liveRelease?.releaseNumber ?? design.layout.template.version_number, look: lookOf(design.layout.theme), scope: liveRelease ? ("theme" as const) : ("home" as const) } : null;

  return (
    <>
      <PageHeader
        title={store.name}
        description={
          storeUrl ? (
            <>
              {active.tenant.name} ·{" "}
              <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline-offset-4 hover:underline">
                {storefrontHost(store.slug, root, active.tenant.publicId)}
              </a>
            </>
          ) : (
            active.tenant.name
          )
        }
        actions={
          <>
            <StatusBadge tone={store.status === "active" ? "active" : "draft"}><span className="capitalize">{store.status}</span></StatusBadge>
            {showAnalytics ? (
              <Link href={ROUTES.analytics} className={buttonVariants({ variant: "outline" })}>
                <BarChart3 aria-hidden /> Analytics
              </Link>
            ) : null}
          </>
        }
      />
      <LiveStoreCard host={storefrontHost(store.slug, root, active.tenant.publicId)} url={storeUrl} templates={templates} published={published} canManage={canManageStore(active)} design={design ? { document: design.layout.template.document, theme: design.layout.theme, groups: design.layout.groups ?? {} } : null} data={previewData} />
      {data ? <AnalyticsView data={data} currency={store.currency} timezone={store.timezone} /> : null}
    </>
  );
}

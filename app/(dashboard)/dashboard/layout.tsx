import { brandProps, getPublicBranding } from "@/services/platform-settings.service";
import Link from "next/link";
import { ExternalLink, Settings, Store } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { AppShell } from "@/components/dashboard/app-shell";
import { Breadcrumbs } from "@/components/dashboard/breadcrumbs";
import { EmptyState } from "@/components/shared/empty-state";
import { CommandSearch } from "@/components/dashboard/command-search";
import { MerchantScope } from "@/components/dashboard/merchant-scope";
import { SkipLink } from "@/components/dashboard/skip-link";
import { Notifications, NotificationsFallback } from "@/components/dashboard/notifications";
import { ThemeToggle } from "@/components/dashboard/theme-toggle";
import { TenantSwitcher } from "@/components/dashboard/tenant-switcher";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { UserMenu } from "@/components/dashboard/user-menu";
import { ROUTES, SIDEBAR_COOKIE } from "@/config/app";
import { canViewDashboard, ROLE_LABELS } from "@/lib/auth/permissions";
import { PlanNotice } from "@/components/billing/plan-notice";
import { hiddenNavHrefs } from "@/components/dashboard/nav-config";
import { UpgradeProvider } from "@/components/billing/upgrade-provider";
import { featureAccess, lockedNavItems, type FeatureKey } from "@/lib/billing/features";
import { getMyEntitlements } from "@/services/billing.service";
import { listSwitchableStores } from "@/services/stores.service";
import { AppError } from "@/lib/errors";
import { storefrontHost, storefrontUrl } from "@/lib/tenant/host";
import { requireWorkspace } from "@/lib/tenant/context";
import { hasStoreHost } from "@/lib/tenant/open-store";
import { getRequestStoreSlug, getStoreAddress, isMainHostRequest } from "@/lib/tenant/request";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Server-side gate for every dashboard page: validated user, DB-verified
  // active tenant (else -> /onboarding), then a role check.
  const { user, active, store, tenants } = await requireWorkspace();
  if (!canViewDashboard(active)) throw new AppError("FORBIDDEN", "You do not have access to this workspace.");

  const onStoreHost = Boolean(await getRequestStoreSlug());
  // The main domain is the StoreForge platform, not a store owner's dashboard: an owner with a store is sent to it on their own store host.
  // Only on the main site itself (Host = the root domain). A store host, or the server's own address while a server action renders this page
  // internally (login does), must never be redirected: that broke the action's response stream.
  if (!onStoreHost && (await isMainHostRequest()) && store && hasStoreHost({ slug: store.slug, publicId: active.tenant.publicId })) redirect(ROUTES.openStore);
  const name = (user.user_metadata?.full_name as string | undefined) ?? "";
  const email = user.email ?? "";
  // The stores section of the workspace menu only appears once there is more than one store to choose from; if the list cannot be read the dashboard still works.
  const switchable = (await listSwitchableStores().catch(() => [])).map((s) => ({ id: s.id, name: s.name, slug: s.slug }));
  const switcherProps = {
    activeTenantId: active.tenant.id,
    storeName: store?.name,
    stores: switchable,
    activeStoreId: store?.id ?? null,
    tenants: tenants.filter((t) => !onStoreHost || t.tenant.id === active.tenant.id).map((t) => ({ id: t.tenant.id, name: t.tenant.name, role: t.role })),
  };
  const role = ROLE_LABELS[active.role];
  const address = store ? await getStoreAddress({ slug: store.slug, publicId: active.tenant.publicId }) : null;
  // On the store's own domain the store is this very address's root, even with no root domain configured.
  const storeUrl = store ? (address?.kind === "custom-domain" ? address.url : storefrontUrl(store.slug, process.env.NEXT_PUBLIC_ROOT_DOMAIN, active.tenant.publicId)) : null;
  const accountLink = (
    <DropdownMenuItem render={<Link href={ROUTES.settings} />}>
      <Settings aria-hidden /> Account settings
    </DropdownMenuItem>
  );
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";
  // One source for the sidebar and the Ctrl+K palette, so they always list the same sections.
  const navKey = active.role === "owner" ? "owner" : "merchant";
  // What the plan includes decides which menu entries carry a lock and the notices. If it cannot be read, plan-gated entries read as locked (fail closed); the API enforces the plan regardless.
  const plan = await getMyEntitlements().catch(() => null);
  // Entries this member may not open at all are hidden; entries the PLAN does not give stay visible with a lock and explain themselves when clicked.
  const hiddenNav = hiddenNavHrefs(active);
  const locks = lockedNavItems(plan, hiddenNav);
  const featureLabels = Object.fromEntries((plan?.features ?? []).map((f) => [f.key, f.label])) as Partial<Record<FeatureKey, string>>;

  return (
    <MerchantScope>
      <SkipLink />
      <UpgradeProvider locks={locks} labels={featureLabels} isOwner={active.role === "owner"} isFree={plan?.isFree ?? false}>
      <AppShell
        navKey={navKey}
        hiddenNav={hiddenNav}
        homeHref={ROUTES.dashboard}
        defaultCollapsed={collapsed}
        {...brandProps(await getPublicBranding())}
        switcher={{
          full: <TenantSwitcher {...switcherProps} />,
          compact: <TenantSwitcher {...switcherProps} compact />,
        }}
        footer={{
          full: <UserMenu name={name} email={email} role={role}>{accountLink}</UserMenu>,
          compact: <UserMenu name={name} email={email} role={role} compact>{accountLink}</UserMenu>,
        }}
        header={
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Breadcrumbs />
            </div>
            <div className="flex items-center gap-2">
              {storeUrl && store ? (
                <a
                  href={storeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  title={`Open ${address?.host ?? storefrontHost(store.slug, process.env.NEXT_PUBLIC_ROOT_DOMAIN, active.tenant.publicId)}`}
                >
                  <ExternalLink aria-hidden /> <span className="hidden sm:inline">View store</span>
                  <span className="sr-only sm:hidden">View store</span>
                </a>
              ) : null}
              <CommandSearch navKey={navKey} hidden={hiddenNav} />
              <ThemeToggle />
              <Suspense fallback={<NotificationsFallback />}>
                <Notifications enabled={featureAccess(plan, "catalog_management") === "enabled"} />
              </Suspense>
            </div>
          </div>
        }
      >
        {plan ? <PlanNotice plan={plan} isOwner={active.role === "owner"} /> : null}
        {/* A team member sees only the stores the Owner gave them. With none yet there is nothing to show: say so instead of failing on every page. */}
        {!store && active.role !== "owner" ? (
          <EmptyState icon={Store} title="You have not been given access to a store yet" description="Ask the owner of this organization to give you access under Stores, in the store's Team access section." />
        ) : (
          children
        )}
      </AppShell>
      </UpgradeProvider>
    </MerchantScope>
  );
}

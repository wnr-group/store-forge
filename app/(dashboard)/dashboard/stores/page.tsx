import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Plus, SearchX, Store } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFilters } from "@/components/shared/list-filters";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { StoreRowActions } from "@/components/stores/store-row-actions";
import { StoreUsageCard } from "@/components/stores/store-usage-card";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROUTES } from "@/config/app";
import { formatDate } from "@/lib/format-date";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { storefrontHost } from "@/lib/tenant/host";
import { storeListQuerySchema } from "@/lib/validations/stores";
import { getStoreUsage, listStores, STORES_PAGE_SIZE } from "@/services/stores.service";

export const metadata: Metadata = { title: "Stores" };

const TONE = { active: "active", inactive: "draft", suspended: "danger", archived: "neutral" } as const;

export default async function StoresPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const query = storeListQuerySchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])));
  const { active, store: current } = await requireWorkspaceCan("dashboard:view");
  const isOwner = active.role === "owner";
  const timezone = current?.timezone ?? "UTC";

  // A failure to read the list is shown on the page (with a way to retry) instead of an empty list that looks like "no stores".
  const [list, usage] = await Promise.all([
    listStores(query).then(
      (r) => ({ ok: true as const, ...r }),
      () => ({ ok: false as const }),
    ),
    getStoreUsage().catch(() => null),
  ]);

  const canAdd = isOwner && (usage?.canCreate ?? true);
  const add = isOwner ? (
    canAdd ? (
      <Link href={`${ROUTES.stores}/new`} className={buttonVariants()}>
        <Plus aria-hidden /> Add store
      </Link>
    ) : (
      <span className={`${buttonVariants({ variant: "outline" })} pointer-events-none opacity-60`} aria-disabled="true" title="Your plan has no room for another store">
        <Plus aria-hidden /> Add store
      </span>
    )
  ) : null;

  return (
    <>
      <PageHeader title="Stores" description="Every store you can work in. Each store has its own products, orders, customers, settings, theme and domains; your plan and team are shared." actions={add} />
      {usage ? (
        <div className="mb-4">
          <StoreUsageCard usage={usage} isOwner={isOwner} />
        </div>
      ) : null}

      {!list.ok ? (
        <EmptyState
          icon={AlertTriangle}
          title="We could not load your stores"
          description="Something went wrong on our side. Your stores are not affected."
          action={
            <Link href={ROUTES.stores} className={buttonVariants({ variant: "outline" })}>
              Try again
            </Link>
          }
        />
      ) : list.total === 0 && !query.q && query.status === "active" ? (
        <EmptyState icon={Store} title="No stores yet" description="Create your first store to start selling." action={add} />
      ) : (
        <>
          <ListFilters
            searchPlaceholder="Search name or address"
            filters={[
              {
                key: "status",
                label: "Show",
                defaultValue: "active",
                options: [
                  { value: "active", label: "Active stores" },
                  { value: "archived", label: "Archived" },
                  { value: "any", label: "All stores" },
                ],
              },
            ]}
          />
          {list.items.length === 0 ? (
            <EmptyState icon={SearchX} title={query.status === "archived" && !query.q ? "No archived stores" : "No stores match"} description="Try a different search or filter." />
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Store</TableHead>
                      <TableHead className="hidden sm:table-cell">Currency</TableHead>
                      <TableHead className="hidden lg:table-cell">Timezone</TableHead>
                      <TableHead className="hidden text-right md:table-cell">Domains</TableHead>
                      <TableHead className="hidden lg:table-cell">Created</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.items.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>
                          <Link href={`${ROUTES.stores}/${s.id}`} className="font-medium hover:text-primary hover:underline">
                            {s.name}
                          </Link>
                          {current?.id === s.id ? <span className="ml-2 text-xs text-muted-foreground">(this dashboard)</span> : null}
                          <span className="block text-xs text-muted-foreground">{s.primaryDomain ?? storefrontHost(s.slug, process.env.NEXT_PUBLIC_ROOT_DOMAIN, active.tenant.publicId)}</span>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">{s.currency}</TableCell>
                        <TableCell className="hidden text-muted-foreground lg:table-cell">{s.timezone}</TableCell>
                        <TableCell className="hidden text-right tabular-nums md:table-cell">{s.domainCount}</TableCell>
                        <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(new Date(s.createdAt), timezone)}</TableCell>
                        <TableCell>
                          <StatusBadge tone={TONE[s.status]}>{s.status[0].toUpperCase() + s.status.slice(1)}</StatusBadge>
                        </TableCell>
                        <TableCell>
                          <StoreRowActions
                            storeId={s.id}
                            name={s.name}
                            archived={s.status === "archived"}
                            canArchive={isOwner && s.status !== "suspended"}
                            canRestore={isOwner}
                            isCurrent={current?.id === s.id}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Pagination page={list.page} pageSize={STORES_PAGE_SIZE} total={list.total} basePath={ROUTES.stores} params={{ q: query.q, status: query.status === "active" ? undefined : query.status }} />
            </>
          )}
        </>
      )}
    </>
  );
}

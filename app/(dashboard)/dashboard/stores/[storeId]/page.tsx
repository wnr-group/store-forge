import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { StoreForm } from "@/components/stores/store-form";
import { StoreMembersForm } from "@/components/stores/store-members-form";
import { StoreRowActions } from "@/components/stores/store-row-actions";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/app";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { findStore, listStoreMembers } from "@/services/stores.service";

export const metadata: Metadata = { title: "Store" };

export default async function StorePage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  if (!z.uuid().safeParse(storeId).success) notFound();
  const { active, store: current } = await requireWorkspaceCan("dashboard:view");
  const store = await findStore(storeId);
  if (!store) notFound();
  const isOwner = active.role === "owner";
  const archived = store.status === "archived";
  const canEdit = !archived && (isOwner || active.permissions.settings === "write");
  // Only the Owner decides who works in a store. A failure to read the list hides the section rather than showing an empty team.
  const members = isOwner && !archived ? await listStoreMembers(store.id).catch(() => null) : null;

  return (
    <>
      <PageHeader
        title={store.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {store.slug}
            <StatusBadge tone={archived ? "neutral" : store.status === "active" ? "active" : store.status === "suspended" ? "danger" : "draft"}>{store.status[0].toUpperCase() + store.status.slice(1)}</StatusBadge>
          </span>
        }
        actions={
          <>
            {archived ? null : (
              <Link href={`${ROUTES.stores}/${store.id}/domains`} className={buttonVariants({ variant: "outline" })}>
                <Globe aria-hidden /> Domains
              </Link>
            )}
            <StoreRowActions storeId={store.id} name={store.name} archived={archived} canArchive={isOwner && store.status !== "suspended"} canRestore={isOwner} isCurrent={current?.id === store.id} hideLinks />
          </>
        }
      />
      {archived ? (
        <p className="mb-4 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          This store is archived: it is not served at its address and does not count toward your plan. Restore it to change it.
        </p>
      ) : null}
      <StoreForm
        mode="edit"
        storeId={store.id}
        canEdit={canEdit}
        currencyLocked={store.currencyLocked}
        publicId={active.tenant.publicId}
        initial={{
          name: store.name,
          slug: store.slug,
          description: store.description ?? "",
          contactEmail: store.contactEmail ?? "",
          contactPhone: store.contactPhone ?? "",
          currency: store.currency,
          timezone: store.timezone,
        }}
        key={store.updatedAt}
      />
      {members ? (
        <div className="mt-6">
          <StoreMembersForm storeId={store.id} storeName={store.name} members={members} key={members.map((m) => `${m.userId}:${m.hasAccess}`).join(",")} />
        </div>
      ) : null}
    </>
  );
}

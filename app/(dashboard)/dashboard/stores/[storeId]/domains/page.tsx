import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { z } from "zod";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { DomainsManager } from "@/components/stores/domains-manager";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/app";
import { canManageStore } from "@/lib/auth/permissions";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { storefrontHost } from "@/lib/tenant/host";
import { findStore, listStoreDomains } from "@/services/stores.service";

export const metadata: Metadata = { title: "Domains" };

export default async function StoreDomainsPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  if (!z.uuid().safeParse(storeId).success) notFound();
  const { active } = await requireWorkspaceCan("dashboard:view");
  const store = await findStore(storeId);
  if (!store) notFound();

  const back = (
    <Link href={`${ROUTES.stores}/${store.id}`} className={buttonVariants({ variant: "outline" })}>
      Store settings
    </Link>
  );
  if (store.status === "archived")
    return (
      <>
        <PageHeader title={`Domains of ${store.name}`} actions={back} />
        <EmptyState icon={AlertTriangle} title="This store is archived" description="An archived store is not served on any address. Restore it to manage its domains." />
      </>
    );

  // The list is read separately so a failure here is shown as such, not as "no domains".
  const domains = await listStoreDomains(store.id).catch(() => null);

  return (
    <>
      <PageHeader title={`Domains of ${store.name}`} description="Serve this store from your own domain. The generated address keeps working as a fallback." actions={back} />
      {domains === null ? (
        <EmptyState
          icon={AlertTriangle}
          title="We could not load the domains"
          description="Something went wrong on our side. Nothing was changed."
          action={
            <Link href={`${ROUTES.stores}/${store.id}/domains`} className={buttonVariants({ variant: "outline" })}>
              Try again
            </Link>
          }
        />
      ) : (
        <DomainsManager
          storeId={store.id}
          storeName={store.name}
          generatedHost={storefrontHost(store.slug, process.env.NEXT_PUBLIC_ROOT_DOMAIN, active.tenant.publicId)}
          redirectToPrimaryDomain={store.redirectToPrimaryDomain}
          domains={domains}
          canManage={canManageStore(active)}
        />
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StoreForm } from "@/components/stores/store-form";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/app";
import { requireWorkspaceCan } from "@/lib/tenant/context";
import { getStoreUsage } from "@/services/stores.service";

export const metadata: Metadata = { title: "Add store" };

export default async function NewStorePage() {
  const { active, store } = await requireWorkspaceCan("store:manage");
  // Creating a store changes what the organization pays for: owner only (the API enforces it too).
  if (active.role !== "owner") redirect(ROUTES.stores);
  const usage = await getStoreUsage().catch(() => null);

  if (usage && !usage.canCreate)
    return (
      <>
        <PageHeader title="Add store" />
        <EmptyState
          icon={AlertTriangle}
          title="Your plan has no room for another store"
          description={`${usage.planName} allows ${usage.max} ${usage.max === 1 ? "store" : "stores"} and you are using ${usage.used}. Archive a store you no longer need, or review your plan.`}
          action={
            <div className="flex gap-2">
              <Link href={ROUTES.stores} className={buttonVariants({ variant: "outline" })}>
                Back to stores
              </Link>
              <Link href={ROUTES.billing} className={buttonVariants()}>
                Plan &amp; billing
              </Link>
            </div>
          }
        />
      </>
    );

  return (
    <>
      <PageHeader title="Add store" description="A new storefront with its own address, products, orders, customers, theme and settings. Nothing is shared with your other stores except your plan and your team." />
      <StoreForm mode="create" defaults={{ currency: store?.currency ?? "INR", timezone: store?.timezone ?? "Asia/Kolkata" }} currencyLocked={false} publicId={active.tenant.publicId} />
    </>
  );
}

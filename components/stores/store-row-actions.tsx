"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArchiveRestore, Archive, ExternalLink, Globe, Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { archiveStoreAction, openStoreDashboardAction, restoreStoreAction } from "@/app/(dashboard)/dashboard/stores/actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/app";

type Props = { storeId: string; name: string; archived: boolean; canArchive: boolean; canRestore: boolean; isCurrent: boolean;
  /** On the store's own page the Domains and Manage links are already there (or pointless), so only the actions are shown. */
  hideLinks?: boolean };

/** What can be done with one store in the list. Archive/restore are for the owner; the API refuses anyone else and a plan with no room. */
export function StoreRowActions({ storeId, name, archived, canArchive, canRestore, isCurrent, hideLinks = false }: Props) {
  const [confirm, setConfirm] = useState<null | "archive" | "restore">(null);
  const router = useRouter();
  const [opening, startOpen] = useTransition();
  const [restoring, startRestore] = useTransition();

  const open = () =>
    startOpen(async () => {
      const res = await openStoreDashboardAction(storeId);
      if (!res.ok) return void toast.error(res.error);
      if (res.data?.url) window.location.assign(res.data.url);
      else if (res.data?.switched) {
        toast.success(`Now working on ${name}`);
        router.refresh();
      }
    });

  // Restoring needs no confirmation (nothing is lost), but it can be refused by the plan: show the API's message.
  const restore = () =>
    startRestore(async () => {
      const res = await restoreStoreAction(storeId);
      if (res.ok) toast.success(`${name} restored`);
      else toast.error(res.error);
    });

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {archived ? null : (
        <>
          {isCurrent ? null : (
            <Button variant="outline" size="sm" onClick={open} disabled={opening} aria-label={`Open the dashboard of ${name}`}>
              {opening ? <Loader2 className="animate-spin" aria-hidden /> : <ExternalLink aria-hidden />}
              <span className="hidden sm:inline">Open</span>
            </Button>
          )}
          {hideLinks ? null : (
            <Link href={`${ROUTES.stores}/${storeId}/domains`} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label={`Domains of ${name}`}>
              <Globe aria-hidden /> <span className="hidden sm:inline">Domains</span>
            </Link>
          )}
        </>
      )}
      {hideLinks ? null : (
        <Link href={`${ROUTES.stores}/${storeId}`} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label={`Settings of ${name}`}>
          <Settings2 aria-hidden /> <span className="hidden sm:inline">Manage</span>
        </Link>
      )}
      {archived && canRestore ? (
        <Button variant="outline" size="sm" onClick={restore} disabled={restoring} aria-label={`Restore ${name}`}>
          {restoring ? <Loader2 className="animate-spin" aria-hidden /> : <ArchiveRestore aria-hidden />}
          <span className="hidden sm:inline">Restore</span>
        </Button>
      ) : null}
      {!archived && canArchive ? (
        <Button variant="ghost" size="sm" onClick={() => setConfirm("archive")} aria-label={`Archive ${name}`}>
          <Archive aria-hidden />
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirm === "archive"}
        onOpenChange={(o) => setConfirm(o ? "archive" : null)}
        title={`Archive ${name}?`}
        description="The store stops being served at its address and its domains, and it no longer counts toward your plan. Nothing is deleted: products and orders are shared with your other stores, and you can restore it later if your plan has room."
        confirmLabel="Archive store"
        successMessage={`${name} archived`}
        onConfirm={() => archiveStoreAction(storeId)}
      />
    </div>
  );
}

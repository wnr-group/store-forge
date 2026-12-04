"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronsUpDown, Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { switchTenantAction } from "@/app/(dashboard)/actions";
import { openStoreDashboardAction } from "@/app/(dashboard)/dashboard/stores/actions";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/config/app";
import { cn } from "@/lib/utils";

type Props = {
  activeTenantId: string;
  tenants: { id: string; name: string; role: string }[];
  storeName?: string;
  /** The organization's stores. With more than one, the menu also lists them so the dashboard can move to another store. */
  stores?: { id: string; name: string }[];
  activeStoreId?: string | null;
  compact?: boolean;
};

/** Workspace switcher. The server re-verifies membership; the id here is only a request. */
export function TenantSwitcher({ activeTenantId, tenants, storeName, stores = [], activeStoreId = null, compact = false }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const active = tenants.find((t) => t.id === activeTenantId);

  const select = (id: string) => {
    if (id === activeTenantId) return;
    startTransition(async () => {
      const result = await switchTenantAction(id);
      if (result && !result.ok) toast.error(result.error);
    });
  };

  // Every store has its own dashboard address (sign-in cookies belong to one address), so choosing another store opens that store's
  // dashboard there, with a one-time code the server makes only for a store of the member's own organization.
  const selectStore = (id: string) => {
    if (id === activeStoreId) return;
    startTransition(async () => {
      const result = await openStoreDashboardAction(id);
      if (!result.ok) return void toast.error(result.error);
      if (result.data?.url) window.location.assign(result.data.url);
      else if (result.data?.switched) router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: "outline" }),
          "h-10 w-full justify-between gap-2 border-sidebar-border bg-card px-2.5 text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-accent-foreground",
          compact && "justify-center px-0",
        )}
        aria-label="Switch workspace"
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Building2 aria-hidden />}
        {compact ? null : (
          <>
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className="block truncate text-sm">{storeName ?? active?.name ?? "Workspace"}</span>
              {storeName ? <span className="block truncate text-[11px] font-normal text-sidebar-foreground">{active?.name}</span> : null}
            </span>
            <ChevronsUpDown className="opacity-60" aria-hidden />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {tenants.map((t) => (
            <DropdownMenuItem key={t.id} onClick={() => select(t.id)}>
              <span className="flex-1 truncate">{t.name}</span>
              <span className="text-xs capitalize text-muted-foreground">{t.role}</span>
              {t.id === activeTenantId ? <Check aria-hidden /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {stores.length > 1 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Stores</DropdownMenuLabel>
              {stores.map((s) => (
                <DropdownMenuItem key={s.id} onClick={() => selectStore(s.id)}>
                  <span className="flex-1 truncate">{s.name}</span>
                  {s.id === activeStoreId ? <Check aria-hidden /> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href={ROUTES.stores} />}>
              <Settings2 aria-hidden /> Manage stores
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

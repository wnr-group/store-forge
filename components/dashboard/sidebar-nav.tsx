"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { useUpgrade } from "@/components/billing/upgrade-provider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { isActive, NAV_SETS, type NavKey } from "./nav-config";

export function SidebarNav({ navKey, hidden = [], collapsed = false, onNavigate }: { navKey: NavKey; hidden?: string[]; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { locks, open } = useUpgrade();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV_SETS[navKey].filter((item) => !hidden.includes(item.href)).map((item, i, items) => {
        const heading = item.group && item.group !== items[i - 1]?.group ? item.group : null;
        const lock = locks[item.href];
        const active = !lock && isActive(pathname, item);
        const row = cn(
          "flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-foreground transition-colors duration-100 outline-none",
          "hover:bg-muted hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
          active && "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent",
          collapsed && "justify-center px-0",
        );
        const icon = <item.icon className={cn("size-4 shrink-0", active ? "text-sidebar-accent-foreground" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden />;
        // A locked entry stays in the menu so people can see what a paid plan adds. It does not navigate: it explains why it is closed.
        const link = lock ? (
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              open(lock.feature, lock.access);
            }}
            aria-haspopup="dialog"
            aria-label={`${item.label}, locked. ${lock.access === "inactive" ? "Renew your plan to use it" : "Needs a paid plan"}`}
            className={cn(row, "w-full text-left")}
          >
            <span className="relative flex shrink-0">
              {icon}
              {collapsed ? <Lock className="absolute -right-1.5 -bottom-1.5 size-2.5 rounded-full bg-sidebar text-muted-foreground" strokeWidth={2.25} aria-hidden /> : null}
            </span>
            {collapsed ? null : (
              <>
                <span className="truncate text-sidebar-foreground/80">{item.label}</span>
                <Lock className="ml-auto size-3.5 shrink-0 text-muted-foreground/70" strokeWidth={1.75} aria-hidden />
              </>
            )}
          </button>
        ) : (
          <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined} aria-label={collapsed ? item.label : undefined} className={row}>
            {icon}
            {collapsed ? null : <span className="truncate">{item.label}</span>}
          </Link>
        );
        if (!collapsed) {
          return (
            <div key={item.href}>
              {heading ? <p className="px-3 pt-4 pb-1 text-xs font-medium text-muted-foreground">{heading}</p> : null}
              {link}
            </div>
          );
        }
        return (
          <Tooltip key={item.href}>
            <TooltipTrigger render={link} />
            <TooltipContent side="right">{lock ? `${item.label} (paid plan)` : item.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

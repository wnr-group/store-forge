import Link from "next/link";
import { Bell, CheckCircle2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ROUTES } from "@/config/app";
import { cn } from "@/lib/utils";
import { listInventory } from "@/services/inventory.service";

const NONE = { total: 0 };

/**
 * Real alerts only: stock that needs attention. Streams in via <Suspense> so the
 * extra queries never delay the page behind it. Stock belongs to the catalogue, so a plan without it has nothing to alert about and the
 * inventory is not even asked; and an answer that cannot be had (a plan that just lapsed, a hiccup) is "no alerts", never a broken page.
 */
export async function Notifications({ enabled = true }: { enabled?: boolean }) {
  const [out, low] = enabled
    ? await Promise.all([listInventory({ q: "", stock: "out", page: 1 }).catch(() => NONE), listInventory({ q: "", stock: "low", page: 1 }).catch(() => NONE)])
    : [NONE, NONE];
  const items = [
    ...(out.total ? [{ key: "out", text: `${out.total} item${out.total === 1 ? " is" : "s are"} out of stock`, href: `${ROUTES.inventory}?stock=out` }] : []),
    ...(low.total ? [{ key: "low", text: `${low.total} item${low.total === 1 ? " is" : "s are"} running low`, href: `${ROUTES.inventory}?stock=low` }] : []),
  ];
  const count = items.length;

  return (
    <Popover>
      <PopoverTrigger className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative")} aria-label={count ? `Notifications, ${count} new` : "Notifications"}>
        <Bell aria-hidden />
        {count ? <span className="absolute top-1 right-1 size-2 rounded-full bg-warning ring-2 ring-background" aria-hidden /> : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <p className="border-b px-3 py-2 text-sm font-medium">Notifications</p>
        {count === 0 ? (
          <p className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-success-text" aria-hidden /> You are all caught up.
          </p>
        ) : (
          <ul className="divide-y">
            {items.map((n) => (
              <li key={n.key}>
                <Link href={n.href} className="block px-3 py-2.5 text-sm hover:bg-muted/60">
                  {n.text}
                  <span className="block text-xs text-muted-foreground">View in inventory</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function NotificationsFallback() {
  return (
    <span className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "pointer-events-none opacity-50")} aria-hidden>
      <Bell />
    </span>
  );
}

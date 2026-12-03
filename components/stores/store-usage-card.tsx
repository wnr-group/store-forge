import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ROUTES } from "@/config/app";
import type { StoreUsage } from "@/services/stores.service";

/**
 * The plan, the stores in use and the most the plan allows. The numbers come from the API (which also enforces them); archived stores
 * are shown but do not count. At the limit the owner is pointed at the plan page, everyone else at the owner.
 */
export function StoreUsageCard({ usage, isOwner }: { usage: StoreUsage; isOwner: boolean }) {
  const unlimited = usage.max === null;
  const percent = unlimited || !usage.max ? 0 : Math.min(100, Math.round((usage.used / usage.max) * 100));
  const near = !unlimited && !usage.limitReached && usage.softLimit !== null && usage.used >= usage.softLimit;
  return (
    <Card>
      <CardContent className="space-y-3 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Plan <span className="font-medium text-foreground">{usage.planName}</span>
          </p>
          <p className="text-sm" aria-live="polite">
            <span className="text-lg font-semibold tabular-nums">{usage.used}</span>
            <span className="text-muted-foreground"> of {unlimited ? "unlimited" : usage.max} {usage.max === 1 ? "store" : "stores"} used</span>
          </p>
        </div>
        {unlimited ? null : (
          <div
            role="progressbar"
            aria-label="Stores used"
            aria-valuemin={0}
            aria-valuemax={usage.max ?? 0}
            aria-valuenow={usage.used}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className={usage.limitReached ? "h-full bg-error" : near ? "h-full bg-warning" : "h-full bg-primary"} style={{ width: `${percent}%` }} />
          </div>
        )}
        {usage.archived > 0 ? (
          <p className="text-xs text-muted-foreground">
            {usage.archived} archived {usage.archived === 1 ? "store does" : "stores do"} not count toward your plan. Restoring one counts it again.
          </p>
        ) : null}
        {usage.limitReached ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-warning/35 bg-warning/10 px-3 py-2 text-sm text-warning-text">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              Your plan allows {usage.max} {usage.max === 1 ? "store" : "stores"} and you are using all of them.{" "}
              {isOwner ? (
                <>
                  To add more, archive a store you no longer need or{" "}
                  <Link href={ROUTES.billing} className="font-medium underline underline-offset-2">review your plan and billing</Link>.
                </>
              ) : (
                "Ask the organization owner to change the plan or archive a store."
              )}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

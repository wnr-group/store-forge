"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { cancelSubscriptionAction } from "@/app/(dashboard)/dashboard/billing/actions";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { money, shortDate } from "@/lib/admin/format";
import type { TenantSubscriptionApi } from "@/lib/api/endpoints/billing-api";
import { RECURRING_CONSENT, subscriptionView, type SubscriptionTone } from "@/lib/billing/subscription";
import { useSubscriptionCheckout } from "./use-subscription-checkout";

const TONE: Record<SubscriptionTone, "active" | "info" | "warning" | "danger" | "neutral"> = { success: "active", info: "info", warning: "warning", danger: "danger", neutral: "neutral" };

/**
 * An organization's automatic renewal: whether Razorpay collects the plan on its own, what it will charge and when, and how to stop it. Every
 * state is said in words. Setting up opens Razorpay's window where the Owner authorizes recurring payments; cancelling stops Razorpay first and
 * keeps the plan until the period already paid for ends. Nothing here grants access: the server shows what Razorpay's verified events recorded.
 */
export function SubscriptionCard({
  subscription,
  planCode,
  planName,
  interval,
  isFree,
}: {
  subscription: TenantSubscriptionApi | null;
  /** The plan the organization is on now, and how it is billed. Automatic renewal is set up for THAT plan. */
  planCode: string;
  planName: string;
  interval: "monthly" | "yearly" | null;
  isFree: boolean;
}) {
  const router = useRouter();
  const { authorize, busy, error, clearError } = useSubscriptionCheckout();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const view = subscriptionView(subscription);
  const status = subscription?.exists ? subscription.status : undefined;
  const cancelRequested = Boolean(subscription?.cancelRequestedAt);

  if (isFree) return <p className="text-sm text-muted-foreground">You are on the Free plan, so there is nothing to renew. Choose a plan below to upgrade; you authorize recurring payments when you do.</p>;

  const live = status !== undefined && ["authenticated", "active", "pending", "halted", "paused"].includes(status);
  const canSetUp = interval !== null && !cancelRequested && (!live || status === "halted");
  const canCancel = live && !cancelRequested;
  const reauthorize = Boolean(subscription?.reauthorizeDue) && !cancelRequested;

  async function cancel() {
    setCancelling(true);
    try {
      const r = await cancelSubscriptionAction();
      if (!r.ok) return void toast.error(r.error);
      toast.success("Automatic renewal cancelled. Your plan stays active until the period you paid for ends.");
      setConfirmCancel(false);
      router.refresh();
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-3" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={TONE[view.tone]}>{view.label}</StatusBadge>
        {subscription?.exists && subscription.totalMinor !== undefined && subscription.currency ? (
          <span className="text-sm text-muted-foreground">
            {money(subscription.totalMinor, subscription.currency)} / {subscription.billingInterval === "yearly" ? "year" : "month"}, taxes included
          </span>
        ) : null}
      </div>
      {view.message ? <p className={view.actionNeeded ? "text-sm font-medium" : "text-sm text-muted-foreground"}>{view.message}</p> : null}
      {subscription?.exists && subscription.nextChargeAt && status === "active" && !cancelRequested ? (
        <dl className="divide-y text-sm">
          <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Next payment</dt><dd>{shortDate(subscription.nextChargeAt)}</dd></div>
          {subscription.remainingCount !== undefined ? <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Payments authorized</dt><dd className="tabular-nums">{subscription.remainingCount} left</dd></div> : null}
        </dl>
      ) : null}
      {reauthorize ? (
        <p role="status" className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
          The payments you authorized are nearly used up ({subscription?.remainingCount} left). Authorize again now so renewals continue without a gap; you will not be charged twice.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canSetUp ? (
          <Button size="sm" disabled={busy} onClick={() => { clearError(); void authorize({ planCode, interval: interval! }); }}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {status === "halted" || status === "created" || status === "completed" ? "Authorize again" : `Set up automatic renewal for ${planName}`}
          </Button>
        ) : null}
        {reauthorize && interval ? (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { clearError(); void authorize({ planCode, interval }); }}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Authorize again
          </Button>
        ) : null}
        {canCancel && !confirmCancel ? <Button size="sm" variant="outline" onClick={() => setConfirmCancel(true)}>Cancel automatic renewal</Button> : null}
      </div>

      {confirmCancel ? (
        <div role="alertdialog" aria-label="Confirm cancelling automatic renewal" className="space-y-2 rounded-lg border p-3 text-sm">
          <p>Stop automatic renewal? Razorpay will not charge you again. Your plan stays active{subscription?.currentEnd ? ` until ${shortDate(subscription.currentEnd)}` : " until the period you paid for ends"}, then it ends unless you pay a renewal invoice or set this up again.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" disabled={cancelling} onClick={() => void cancel()}>
              {cancelling ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Yes, cancel renewal
            </Button>
            <Button size="sm" variant="outline" disabled={cancelling} onClick={() => setConfirmCancel(false)}>Keep it</Button>
          </div>
        </div>
      ) : null}

      {error ? <p role="alert" className="text-sm text-error">{error}</p> : null}
      {canSetUp ? <p className="text-xs text-muted-foreground">{RECURRING_CONSENT}</p> : null}
    </div>
  );
}

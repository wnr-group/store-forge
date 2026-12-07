"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { startPlanChangeAction } from "@/app/(dashboard)/dashboard/billing/actions";
import { effectiveInterval, hasYearlyOption, priceView, savingsPercent, type Interval } from "@/components/landing/pricing-utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PublicPlan } from "@/services/public-plans.service";
import { useInvoiceCheckout } from "./use-invoice-checkout";

/**
 * The plans an Owner can buy from the dashboard. Choosing one only asks the API for an invoice at the plan's own price; the plan applies
 * after Razorpay Checkout and the server's own check of the payment (never because this screen says so). A checkout that is closed or fails
 * leaves the plan as it was and the invoice open under "To pay", so it can be finished later.
 */
export function ChoosePlan({
  plans,
  currentPlanCode,
  currentIsActive,
  currentLapsed = false,
}: {
  /** Paid plans only: the Free plan is not something to buy. */
  plans: PublicPlan[];
  currentPlanCode: string;
  /** The current plan is paid and active (a lapsed one can be bought again). */
  currentIsActive: boolean;
  /** The current plan was paid for and has lapsed: buying it again renews it. */
  currentLapsed?: boolean;
}) {
  const [interval, setInterval] = useState<Interval>("monthly");
  const [choosing, setChoosing] = useState<string | null>(null);
  const { pay, error, clearError } = useInvoiceCheckout();
  const yearly = hasYearlyOption(plans);
  const bestSaving = Math.max(0, ...plans.map((p) => savingsPercent(p)));

  async function choose(plan: PublicPlan) {
    setChoosing(plan.code);
    clearError();
    try {
      const started = await startPlanChangeAction({ planCode: plan.code, interval: effectiveInterval(plan, interval) });
      if (!started.ok || !started.data) {
        toast.error(started.ok ? "Could not start the purchase. Please try again." : started.error);
        return;
      }
      const outcome = await pay(started.data.id, started.data.number);
      if (outcome === "paid") toast.success(`The ${plan.name} plan is active. Your features are unlocked.`);
    } finally {
      setChoosing(null);
    }
  }

  if (plans.length === 0) return <p className="text-sm text-muted-foreground">No plans are available to buy right now. Please contact Kanova Store.</p>;

  return (
    <div className="space-y-4">
      {yearly ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border bg-background p-0.5" role="group" aria-label="Billing period">
            {(["monthly", "yearly"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={interval === v} onClick={() => setInterval(v)} className={cn("h-8 rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", interval === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                {v === "monthly" ? "Monthly" : "Yearly"}
              </button>
            ))}
          </div>
          {bestSaving > 0 ? <span className="text-sm text-muted-foreground">Save up to {bestSaving}% with yearly billing</span> : null}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const price = priceView(plan, interval);
          const current = plan.code === currentPlanCode && currentIsActive;
          return (
            <article key={plan.code} className="flex flex-col rounded-lg border bg-card p-5" aria-labelledby={`plan-${plan.code}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 id={`plan-${plan.code}`} className="text-base font-semibold">{plan.name}</h3>
                {current ? <Badge variant="secondary">Current plan</Badge> : plan.trialDays > 0 ? <Badge variant="outline">{plan.trialDays}-day trial</Badge> : null}
              </div>
              {plan.description ? <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p> : null}
              <p className="mt-4">
                <span className="text-3xl font-semibold tracking-tight">{price.amount}</span>
                {price.per ? <span className="ml-1 text-sm text-muted-foreground">{price.per}</span> : null}
              </p>
              {price.note ? <p className="text-xs text-muted-foreground">{price.note}</p> : null}
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {plan.features.map((f) => (
                  <li key={f.key} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
              <Button className="mt-5" variant={current ? "outline" : "default"} disabled={current || choosing !== null} onClick={() => void choose(plan)}>
                {choosing === plan.code ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {current ? "Your current plan" : currentLapsed && plan.code === currentPlanCode ? `Renew ${plan.name}` : `Choose ${plan.name}`}
              </Button>
            </article>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Taxes, if any, are added to the invoice. You see the exact total before you pay, and pay through Razorpay: your card or bank details never reach Kanova Store.</p>
      {error ? <p role="alert" className="text-sm text-error">{error}</p> : null}
    </div>
  );
}

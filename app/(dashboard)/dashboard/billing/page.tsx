import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Check, Minus } from "lucide-react";
import { InvoiceBadge, SubscriptionBadge } from "@/components/admin/billing-badges";
import { UsageBar } from "@/components/admin/usage-bar";
import { ChoosePlan } from "@/components/billing/choose-plan";
import { PayInvoiceButton } from "@/components/billing/pay-invoice-button";
import { SubscriptionCard } from "@/components/billing/subscription-card";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROUTES } from "@/config/app";
import { money, shortDate } from "@/lib/admin/format";
import { canManageBilling } from "@/lib/auth/permissions";
import { bytesText } from "@/lib/billing/format";
import { requireWorkspace } from "@/lib/tenant/context";
import { getMyBilling, getMyEntitlements, getMySubscription, getPlanChangeState } from "@/services/billing.service";
import { getPublicPlans } from "@/services/public-plans.service";

/** Why a plan cannot be bought here, in words for the Owner. */
const CANNOT_BUY: Record<string, string> = {
  canceled: "Your subscription was cancelled by Kanova Store. Contact Kanova Store to restore it.",
  past_due: "Your subscription is past due. Pay the unpaid invoice below to continue.",
  paid_plan_active: "You are on a paid plan. To switch to another paid plan, contact Kanova Store.",
  no_subscription: "This organization has no subscription. Contact Kanova Store to assign a plan.",
};

export const metadata: Metadata = { title: "Plan & billing" };

export default async function BillingPage() {
  const { active } = await requireWorkspace();
  // Owner-only. The service, the API and the database repeat this check; this is just the friendly redirect.
  if (!canManageBilling(active)) redirect(ROUTES.dashboard);
  const [billing, plan, change, publicPlans, subscription] = await Promise.all([getMyBilling(), getMyEntitlements(true), getPlanChangeState().catch(() => null), getPublicPlans(), getMySubscription().catch(() => null)]);
  const interval = billing.billingInterval === "yearly" || billing.billingInterval === "monthly" ? billing.billingInterval : null;
  // Only plans with a price can be bought; the Free plan is where an account starts, not something to purchase.
  const buyable = publicPlans.filter((p) => p.monthlyPriceMinor > 0 || p.yearlyPriceMinor > 0);
  const unpaid = billing.recentInvoices.filter((i) => i.status === "open");
  const trialEnd = plan.subscriptionStatus === "trialing" ? plan.trialEndsAt : null;

  return (
    <>
      <PageHeader title="Plan & billing" description={`Your Kanova Store plan, what ${active.tenant.name} has used, and what you owe.`} />

      {!plan.entitled ? (
        <div role="alert" className="mb-5 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <span>Your subscription is {plan.subscriptionStatus === "expired" ? "expired" : "not active"}, so paid features are switched off. {change?.allowed ? "Choose a plan below to switch them back on, or pay any unpaid invoice." : "Pay any unpaid invoice below, or contact Kanova Store."}</span>
        </div>
      ) : billing.overdue ? (
        <div role="alert" className="mb-5 flex items-start gap-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
          <span>You have an overdue invoice. Pay it soon to keep your plan active.</span>
        </div>
      ) : null}

      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <SectionCard title="Your plan" aside={<SubscriptionBadge status={plan.subscriptionStatus} />}>
            <dl className="divide-y text-sm">
              <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Plan</dt><dd className="font-medium">{plan.planName}</dd></div>
              <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Billed</dt><dd>{billing.billingInterval === "yearly" ? "Yearly" : billing.billingInterval === "monthly" ? "Monthly" : "—"}</dd></div>
              {trialEnd ? <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Trial ends</dt><dd>{shortDate(trialEnd)}</dd></div> : null}
              <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Renews</dt><dd>{shortDate(billing.renewsAt)}</dd></div>
              <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">Unpaid invoices</dt><dd className="tabular-nums">{billing.openInvoices}</dd></div>
            </dl>
            <p className="text-xs text-muted-foreground">{change?.allowed ? "Choose a plan below to upgrade. Payment is secured by Razorpay." : (CANNOT_BUY[change?.reason ?? ""] ?? "To change your plan, contact Kanova Store.")}</p>
          </SectionCard>

          <SectionCard title="Usage" description="How much of each limit you have used.">
            <ul className="space-y-3">
              {plan.limits.map((l) => (
                <li key={l.key} className="space-y-1">
                  <span className="text-sm font-medium">{l.label}</span>
                  <UsageBar used={l.used} hard={l.hard} percent={l.percent} level={l.level} format={l.unit === "bytes" ? bytesText : undefined} />
                  {!l.enforced ? <span className="block text-xs text-muted-foreground">Shown for your information; it does not stop you.</span> : null}
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>

        <SectionCard title="Automatic renewal" description="Let Razorpay pay your plan for you each period. You authorize it once and can cancel any time.">
          <SubscriptionCard subscription={subscription} planCode={plan.planCode} planName={plan.planName} interval={interval} isFree={plan.isFree} />
        </SectionCard>

        {change?.allowed ? (
          <section id="plans" aria-label="Choose a plan" className="scroll-mt-20">
            <SectionCard title={plan.isFree ? "Upgrade your plan" : "Choose a plan"} description={plan.isFree ? "You are on the Free plan. A paid plan unlocks your catalog, orders and storefront." : "Pick a plan to switch your paid features back on. Nothing you saved was deleted."}>
              <ChoosePlan plans={buyable} currentPlanCode={plan.planCode} currentIsActive={plan.entitled && !plan.isFree} currentLapsed={!plan.entitled} />
            </SectionCard>
          </section>
        ) : null}

        <SectionCard title="Features" description="What your plan includes.">
          <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {plan.features.map((f) => (
              <li key={f.key} className="flex items-center gap-2">
                {f.enabled ? <Check className="size-4 text-success-text" aria-hidden /> : <Minus className="size-4 text-muted-foreground" aria-hidden />}
                <span className={f.enabled ? "" : "text-muted-foreground"}>{f.label}</span>
                <span className="sr-only">{f.enabled ? "included" : "not included"}</span>
              </li>
            ))}
          </ul>
        </SectionCard>

        {unpaid.length > 0 ? (
          <SectionCard title="To pay" description="Payments go through Razorpay. Your card or bank details are entered in Razorpay's window and never reach Kanova Store.">
            <ul className="divide-y">
              {unpaid.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <Link href={`${ROUTES.billing}/invoices/${i.id}`} className="font-medium hover:underline">{i.number}</Link>
                    <p className="text-xs text-muted-foreground">{i.planName} plan · due {shortDate(i.dueAt)}{i.overdue ? " · overdue" : ""}</p>
                  </div>
                  <PayInvoiceButton invoiceId={i.id} number={i.number} totalMinor={i.totalMinor} currency={i.currency} />
                </li>
              ))}
            </ul>
          </SectionCard>
        ) : null}

        <SectionCard title="Recent invoices" aside={<Link href={`${ROUTES.billing}/invoices`} className="text-sm underline">All invoices</Link>}>
          {billing.recentInvoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invoices yet. Invoices are issued for paid plans, before each renewal.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>Invoice</TableHead>
                    <TableHead className="hidden sm:table-cell">Issued</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {billing.recentInvoices.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell><Link href={`${ROUTES.billing}/invoices/${i.id}`} className="font-medium hover:underline">{i.number}</Link></TableCell>
                      <TableCell className="hidden sm:table-cell">{shortDate(i.issuedAt)}</TableCell>
                      <TableCell className="text-right tabular-nums">{money(i.totalMinor, i.currency)}</TableCell>
                      <TableCell><InvoiceBadge status={i.status} overdue={i.overdue} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </SectionCard>
      </div>
    </>
  );
}

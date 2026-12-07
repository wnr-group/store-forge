import Link from "next/link";
import { ArrowRight, Check, Circle } from "lucide-react";
import { LockedButton } from "@/components/dashboard/locked-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ROUTES } from "@/config/app";
import type { MyEntitlementsApi } from "@/lib/api/endpoints/billing-api";
import { FEATURE_LABEL, featureAccess, type FeatureAccess, type FeatureKey } from "@/lib/billing/features";
import { FEATURE_PITCH } from "@/lib/billing/upgrade-copy";
import { cn } from "@/lib/utils";

type Closed = Exclude<FeatureAccess, "enabled">;

/** What the paid plans add, in the order a new store needs them. Each entry says what it is and opens the upgrade dialog when clicked. */
const PAID_AREAS: { feature: FeatureKey; title: string; includes: string }[] = [
  { feature: "catalog_management", title: "Catalog", includes: "Products, categories, collections and inventory" },
  { feature: "order_management", title: "Orders and customers", includes: "Orders, customers, shipping and taxes" },
  { feature: "storefront_design", title: "Storefront design", includes: "Themes, the theme editor and navigation" },
  { feature: "discount_codes", title: "Marketing", includes: "Discount codes, campaigns and abandoned carts" },
  { feature: "advanced_reports", title: "Analytics", includes: "Sales, product and customer reports" },
];

/** What every plan, the Free one included, can use. */
const ALWAYS_OPEN: { title: string; includes: string; href: string }[] = [
  { title: "Settings", includes: "Your store's name, address and details", href: ROUTES.settings },
  { title: "Plan & billing", includes: "Your plan, invoices and upgrades", href: ROUTES.billing },
  { title: "Integrations", includes: "Connect services to your store", href: ROUTES.integrations },
  { title: "Stores", includes: "Your store and its address", href: ROUTES.stores },
];

function statusOf(plan: MyEntitlementsApi | null): { label: string; tone: "active" | "neutral" | "danger"; text: string } {
  if (!plan) return { label: "Plan unavailable", tone: "neutral", text: "We could not check your plan just now. Reload the page in a moment." };
  if (!plan.entitled) return { label: "Subscription expired", tone: "danger", text: "Your paid features are switched off until you renew. Everything you saved is kept." };
  if (plan.isFree) return { label: "Free plan", tone: "neutral", text: "You can set up your store profile now. Choose a plan when you are ready to add products and start selling." };
  return { label: plan.planName, tone: "active", text: "Your plan does not include the store features yet." };
}

/**
 * The first screen for a customer whose plan does not run a store yet (the Free plan, or a lapsed subscription): a welcome, where they
 * stand, what to do next, and what a plan adds. It shows no figures at all (no orders, revenue or product counts), because there is
 * nothing to count and invented numbers would mislead. The paid areas stay visible and explain themselves when clicked.
 */
export function GettingStarted({
  firstName,
  storeName,
  host,
  plan,
  isOwner,
}: {
  firstName: string;
  storeName: string;
  host: string | null;
  plan: MyEntitlementsApi | null;
  isOwner: boolean;
}) {
  const status = statusOf(plan);
  const lapsed = plan !== null && !plan.entitled;
  const access = (key: FeatureKey): Closed => (featureAccess(plan, key) === "enabled" ? "missing" : (featureAccess(plan, key) as Closed));
  const labelOf = (key: FeatureKey) => plan?.features.find((f) => f.key === key)?.label ?? FEATURE_LABEL[key];

  const steps: { title: string; text: string; done: boolean; href?: string; cta?: string; locked?: FeatureKey }[] = [
    { title: "Create your store", text: `${storeName} is set up and ready${host ? ` at ${host}` : ""}.`, done: true },
    { title: "Review your store details", text: "Check the name, contact details and address your customers will see.", done: false, href: ROUTES.settings, cta: "Open settings" },
    { title: "Choose a plan", text: lapsed ? "Renew to switch your paid features back on." : "Pick the plan that fits, and pay securely with Razorpay.", done: false, href: isOwner ? `${ROUTES.billing}#plans` : undefined, cta: isOwner ? (lapsed ? "Renew plan" : "View plans") : undefined },
    { title: "Add your products", text: "Products, prices, pictures and stock.", done: false, locked: "catalog_management" },
    { title: "Choose and publish a theme", text: "Pick a look, make it yours and put your store online.", done: false, locked: "storefront_design" },
    { title: "Start taking orders", text: "Orders, customers, shipping and taxes.", done: false, locked: "order_management" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>
          <p className="text-sm text-muted-foreground">
            {storeName}
            {host ? <> · {host}</> : null}
          </p>
        </div>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>

      <Card className="gap-3">
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-sm font-semibold">Your subscription</CardTitle>
            <CardDescription className="max-w-prose">{status.text}</CardDescription>
          </div>
          {isOwner && plan ? (
            <Link href={`${ROUTES.billing}#plans`} className={cn(buttonVariants({ size: "sm" }), "shrink-0")}>
              {lapsed ? "Renew plan" : "View plans"} <ArrowRight aria-hidden />
            </Link>
          ) : null}
        </CardHeader>
        {!isOwner ? (
          <CardContent>
            <p className="text-sm text-muted-foreground">Only the store owner can change the plan. Ask them to upgrade when you need more.</p>
          </CardContent>
        ) : null}
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-sm font-semibold">Getting started</CardTitle>
          <CardDescription>{doneCount} of {steps.length} steps done</CardDescription>
        </CardHeader>
        <ol className="divide-y">
          {steps.map((step) => (
            <li key={step.title} className="flex items-start gap-3 px-6 py-4">
              <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border", step.done ? "border-foreground bg-foreground text-background" : "text-muted-foreground")} aria-hidden>
                {step.done ? <Check className="size-3" strokeWidth={3} /> : <Circle className="size-1.5 fill-current" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {step.title}
                  <span className="sr-only">{step.done ? " (done)" : ""}</span>
                </p>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
              {step.locked ? (
                <div className="w-28 shrink-0 self-center">
                  <LockedButton feature={step.locked} access={access(step.locked)} className="justify-end text-sm text-muted-foreground hover:text-foreground">
                    <span className="sr-only">{labelOf(step.locked)}, locked. </span>
                    <span aria-hidden>Locked</span>
                  </LockedButton>
                </div>
              ) : step.href && step.cta ? (
                <Link href={step.href} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 self-center")}>
                  {step.cta}
                </Link>
              ) : null}
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="text-sm font-semibold">Open on every plan</CardTitle>
            <CardDescription>Ready to use right now.</CardDescription>
          </CardHeader>
          <ul className="divide-y">
            {ALWAYS_OPEN.filter((a) => a.href !== ROUTES.billing || isOwner).map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="flex items-center gap-3 px-6 py-3 text-sm outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{a.title}</span>
                    <span className="block text-muted-foreground">{a.includes}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="text-sm font-semibold">{lapsed ? "Switched off until you renew" : "Unlock with a paid plan"}</CardTitle>
            <CardDescription>{lapsed ? "Nothing is deleted. These come back when you renew." : "Select one to see what it does."}</CardDescription>
          </CardHeader>
          <ul className="divide-y">
            {PAID_AREAS.map((a) => (
              <li key={a.feature}>
                <LockedButton feature={a.feature} access={access(a.feature)} className="rounded-none px-6 py-3 text-sm hover:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{a.title}</span>
                    <span className="block text-muted-foreground">{a.includes}</span>
                    <span className="sr-only">{FEATURE_PITCH[a.feature].summary}</span>
                  </span>
                </LockedButton>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

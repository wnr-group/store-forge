import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { ROUTES } from "@/config/app";
import type { FeatureAccess, FeatureKey } from "@/lib/billing/features";
import { upgradeContent } from "@/lib/billing/upgrade-copy";
import { cn } from "@/lib/utils";

type Props = { label: string; access: Exclude<FeatureAccess, "enabled">; isOwner: boolean; className?: string; feature?: FeatureKey; isFree?: boolean };

/**
 * Shown instead of a screen (or a section) the plan does not include, so opening a locked address directly (a bookmark, a link) explains
 * what the screen is and how to get it instead of showing an error. It says the same thing as the upgrade dialog (they share the copy).
 * Only the Owner can change the plan, so only they get the button; everyone else is told who to ask. Display only: the API refuses the
 * calls too.
 */
export function FeatureLocked({ label, access, isOwner, className, feature, isFree = false }: Props) {
  if (feature) {
    const c = upgradeContent(feature, label, access, { isFree, isOwner });
    return (
      <div className={cn("mx-auto flex max-w-xl flex-col items-center rounded-lg border bg-card px-6 py-12 text-center", className)}>
        <span className="mb-4 flex size-11 items-center justify-center rounded-lg border bg-muted text-foreground" aria-hidden>
          <Lock className="size-5" strokeWidth={1.75} />
        </span>
        <h2 className="text-base font-semibold">{c.title}</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{c.reason}</p>
        <div className="mt-6 w-full max-w-md rounded-lg border bg-muted/30 p-4 text-left">
          <p className="text-sm font-medium">{c.summary}</p>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            {c.bullets.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-foreground" strokeWidth={2} aria-hidden />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
        {c.cta ? (
          <Link href={`${ROUTES.billing}#plans`} className={cn(buttonVariants(), "mt-6")}>
            {c.cta}
          </Link>
        ) : null}
        {c.ownerNote ? <p className="mt-6 text-sm text-muted-foreground">{c.ownerNote}</p> : null}
      </div>
    );
  }
  // A section of a page that is otherwise open (an integration provider, the team list): a short notice without the sales detail.
  const title = access === "unknown" ? `${label} is unavailable right now` : access === "inactive" ? `${label} is switched off` : `${label} is not included in your plan`;
  const description =
    access === "unknown"
      ? "We could not check what your plan includes. Reload the page, or try again in a moment."
      : access === "inactive"
        ? "Your subscription is not active, so paid features are off. Renew your plan to use this again."
        : "Upgrade your plan to use this feature.";
  return (
    <EmptyState
      className={className}
      icon={Lock}
      title={title}
      description={isOwner || access === "unknown" ? description : `${description} Ask the store owner to change the plan.`}
      action={
        access === "unknown" ? null : isOwner ? (
          <Link href={`${ROUTES.billing}#plans`} className={buttonVariants()}>
            Upgrade plan
          </Link>
        ) : null
      }
    />
  );
}

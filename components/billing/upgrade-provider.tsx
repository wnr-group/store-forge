"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Check, Lock } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROUTES } from "@/config/app";
import { FEATURE_LABEL, type FeatureAccess, type FeatureKey, type NavLock } from "@/lib/billing/features";
import { upgradeContent } from "@/lib/billing/upgrade-copy";
import { cn } from "@/lib/utils";

type Closed = Exclude<FeatureAccess, "enabled">;

type UpgradeContextValue = {
  /** The menu entries the plan does not give, by href. */
  locks: Record<string, NavLock>;
  /** Opens the upgrade dialog for a feature. One dialog serves the whole dashboard. */
  open: (feature: FeatureKey, access?: Closed) => void;
};

const UpgradeContext = createContext<UpgradeContextValue>({ locks: {}, open: () => undefined });

/** The locked menu entries and the way to open the upgrade dialog. Outside the provider (the admin area) nothing is locked. */
export const useUpgrade = () => useContext(UpgradeContext);

/**
 * Holds the dashboard's one upgrade dialog. It only opens when someone clicks a locked entry, never by itself, so a customer exploring the
 * dashboard is not interrupted. The dialog says why the entry is closed and what the feature does, and sends the Owner to the plans; it
 * is display only, because the API refuses the feature's calls whatever the screen shows.
 */
export function UpgradeProvider({
  locks,
  labels,
  isOwner,
  isFree,
  children,
}: {
  locks: Record<string, NavLock>;
  /** The plan's own names for its features (falls back to the built-in names). */
  labels: Partial<Record<FeatureKey, string>>;
  isOwner: boolean;
  isFree: boolean;
  children: React.ReactNode;
}) {
  const [shown, setShown] = useState<{ feature: FeatureKey; access: Closed } | null>(null);
  const open = useCallback((feature: FeatureKey, access: Closed = "missing") => setShown({ feature, access }), []);
  const value = useMemo(() => ({ locks, open }), [locks, open]);
  const label = shown ? (labels[shown.feature] ?? FEATURE_LABEL[shown.feature]) : "";
  const content = shown ? upgradeContent(shown.feature, label, shown.access, { isFree, isOwner }) : null;

  return (
    <UpgradeContext.Provider value={value}>
      {children}
      <Dialog open={shown !== null} onOpenChange={(o) => { if (!o) setShown(null); }}>
        <DialogContent className="sm:max-w-md">
          {content ? (
            <>
              <DialogHeader className="items-start gap-3 text-left">
                <span className="flex size-10 items-center justify-center rounded-lg border bg-muted text-foreground" aria-hidden>
                  <Lock className="size-5" strokeWidth={1.75} />
                </span>
                <DialogTitle className="text-lg leading-snug">{content.title}</DialogTitle>
                <DialogDescription className="text-left">{content.reason}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                <p className="text-sm font-medium">{content.summary}</p>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {content.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-foreground" strokeWidth={2} aria-hidden />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {content.ownerNote ? <p className="text-sm text-muted-foreground">{content.ownerNote}</p> : null}
              <DialogFooter className="gap-2 sm:gap-2">
                <Button variant="ghost" onClick={() => setShown(null)}>Not now</Button>
                {content.cta ? (
                  <Link href={`${ROUTES.billing}#plans`} onClick={() => setShown(null)} className={cn(buttonVariants())}>
                    {content.cta}
                  </Link>
                ) : null}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </UpgradeContext.Provider>
  );
}

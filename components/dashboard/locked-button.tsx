"use client";

import { Lock } from "lucide-react";
import { useUpgrade } from "@/components/billing/upgrade-provider";
import type { FeatureAccess, FeatureKey } from "@/lib/billing/features";
import { cn } from "@/lib/utils";

/** A button that stands where a locked feature would be: it shows the lock and opens the upgrade dialog (it never navigates). */
export function LockedButton({
  feature,
  access = "missing",
  className,
  children,
}: {
  feature: FeatureKey;
  access?: Exclude<FeatureAccess, "enabled">;
  className?: string;
  children: React.ReactNode;
}) {
  const { open } = useUpgrade();
  return (
    <button
      type="button"
      onClick={() => open(feature, access)}
      aria-haspopup="dialog"
      className={cn("group flex w-full items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      {children}
      <Lock className="ml-auto size-3.5 shrink-0 text-muted-foreground/70" strokeWidth={1.75} aria-label="Needs a paid plan" />
    </button>
  );
}

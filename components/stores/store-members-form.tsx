"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { setStoreMembersAction } from "@/app/(dashboard)/dashboard/stores/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useFormErrors } from "@/lib/forms/use-form-errors";
import type { StoreMember } from "@/services/stores.service";

type Props = { storeId: string; storeName: string; members: StoreMember[] };

/**
 * Who works in this store. A member sees only the stores the Owner gave them: its products, orders, customers and settings. The Owner
 * always has access to every store and is shown for information only. The API checks again that every person belongs to this organization.
 */
export function StoreMembersForm({ storeId, storeName, members }: Props) {
  const router = useRouter();
  const team = members.filter((m) => m.role !== "owner");
  const owners = members.filter((m) => m.role === "owner");
  const [selected, setSelected] = useState(() => new Set(team.filter((m) => m.hasAccess).map((m) => m.userId)));
  const { formError, pending, fail, submit: send } = useFormErrors();
  const changed = team.some((m) => m.hasAccess !== selected.has(m.userId));

  const toggle = (userId: string, on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(userId);
      else next.delete(userId);
      return next;
    });

  const save = () =>
    send(async () => {
      const res = await setStoreMembersAction(storeId, { userIds: [...selected] });
      if (!res.ok) return void fail(res);
      toast.success(`Team access for ${storeName} saved`);
      router.refresh();
    });

  return (
    <section aria-labelledby="store-team-title" className="max-w-3xl space-y-4 rounded-lg border bg-card p-5">
      <div className="space-y-1">
        <h2 id="store-team-title" className="text-base font-semibold tracking-tight">Team access</h2>
        <p className="text-sm text-muted-foreground">Choose who can work in {storeName}. A team member only sees the stores they are given; they never see the other stores&apos; products, orders or customers.</p>
      </div>
      {formError ? <div role="alert" className="rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">{formError}</div> : null}

      <ul className="divide-y rounded-lg border" aria-label="People in your organization">
        {owners.map((m) => (
          <li key={m.userId} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{m.fullName ?? m.email}</span>
              <span className="block truncate text-xs text-muted-foreground">{m.email}</span>
            </span>
            <span className="text-xs text-muted-foreground">Owner: always has access</span>
          </li>
        ))}
        {team.length === 0 ? <li className="px-3 py-4 text-sm text-muted-foreground">You have no team members yet. Add them under Team members.</li> : null}
        {team.map((m) => {
          const id = `store-member-${m.userId}`;
          return (
            <li key={m.userId} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <Checkbox id={id} checked={selected.has(m.userId)} onCheckedChange={(on) => toggle(m.userId, on === true)} disabled={pending} aria-label={`${m.fullName ?? m.email} can work in ${storeName}`} />
              <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                <span className="block truncate font-medium">{m.fullName ?? m.email}</span>
                <span className="block truncate text-xs text-muted-foreground">{m.email}</span>
              </label>
            </li>
          );
        })}
      </ul>

      {team.length > 0 ? (
        <div className="flex justify-end">
          <Button type="button" onClick={save} disabled={pending || !changed}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null} Save team access
          </Button>
        </div>
      ) : null}
    </section>
  );
}

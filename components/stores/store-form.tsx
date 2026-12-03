"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { checkSlugAction, createStoreAction, updateStoreAction } from "@/app/(dashboard)/dashboard/stores/actions";
import { useRegionalOptions } from "@/components/stores/regional-options";
import { FormField } from "@/components/shared/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ROUTES } from "@/config/app";
import { useFormErrors } from "@/lib/forms/use-form-errors";
import { storefrontHost } from "@/lib/tenant/host";
import { storeSlugSchema } from "@/lib/validations/company";
import { createStoreSchema, editStoreSchema } from "@/lib/validations/stores";

type Initial = { name: string; slug: string; description: string; contactEmail: string; contactPhone: string; currency: string; timezone: string };
type Props =
  | { mode: "create"; defaults: { currency: string; timezone: string }; currencyLocked: boolean; publicId: string }
  | { mode: "edit"; storeId: string; initial: Initial; currencyLocked: boolean; publicId: string; canEdit: boolean };

type SlugState = "idle" | "checking" | "available" | "taken" | "invalid";

const slugFromName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");

/**
 * Create or edit a store. The address is checked while typing (the API checks again on save: availability can change in between),
 * and nothing about the organization is sent: the server takes it from the signed-in member's workspace.
 */
export function StoreForm(props: Props) {
  const router = useRouter();
  const create = props.mode === "create";
  const initial: Initial = create ? { name: "", slug: "", description: "", contactEmail: "", contactPhone: "", ...props.defaults } : props.initial;
  const [v, setV] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(!create);
  const [checked, setChecked] = useState<{ slug: string; available: boolean | null } | null>(null);
  const { errors, formError, pending, validate, validateField, clear, fail, submit: send } = useFormErrors();
  const { currencies, zones } = useRegionalOptions(initial);
  const off = pending || (!create && !props.canEdit);
  const schema = create ? createStoreSchema : editStoreSchema;

  // Live availability. What the field shows is derived while rendering; only the answer from the server is stored (when it arrives).
  const slug = v.slug.trim().toLowerCase();
  const ownAddress = !create && slug === initial.slug;
  const slugValid = storeSlugSchema.safeParse(slug).success;
  const slugState: SlugState =
    !slug || ownAddress ? "idle" : !slugValid ? "invalid" : checked?.slug !== slug ? "checking" : checked.available === null ? "idle" : checked.available ? "available" : "taken";

  // Wait for a pause in typing, ask only for a valid address that is not the store's own current one. A reply for an address that is no
  // longer in the field is ignored (the effect is cleaned up first).
  useEffect(() => {
    if (!slug || ownAddress || !slugValid) return;
    let current = true;
    const timer = setTimeout(async () => {
      const res = await checkSlugAction(slug).catch(() => null);
      if (current) setChecked({ slug, available: res?.ok ? Boolean(res.data?.available) : null });
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [slug, ownAddress, slugValid]);

  const set = (k: keyof Initial) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setV((cur) => ({ ...cur, [k]: value, ...(create && k === "name" && !slugTouched ? { slug: slugFromName(value) } : {}) }));
    if (k === "slug") setSlugTouched(true);
    clear(k);
  };
  const blur = (k: keyof Initial) => () => validateField(schema, v, k);

  const submit = () => {
    if (!validate(schema, v)) return;
    if (slugState === "taken") return void fail({ ok: false, error: "That store address is not available.", fieldErrors: { slug: "This store address is not available." } });
    send(async () => {
      const res = create ? await createStoreAction(v) : await updateStoreAction(props.storeId, v);
      if (!res.ok) {
        fail(res);
        return;
      }
      toast.success(create ? "Store created" : "Store saved");
      if (create) router.push(`${ROUTES.stores}/${(res.data as { id: string }).id}/domains`);
      else router.refresh();
    });
  };

  const hostHint = `Served at ${storefrontHost(v.slug || "your-store", process.env.NEXT_PUBLIC_ROOT_DOMAIN, props.publicId)}`;
  const slugHint =
    slugState === "checking" ? (
      <span className="inline-flex items-center gap-1"><Loader2 className="size-3 animate-spin" aria-hidden /> Checking…</span>
    ) : slugState === "available" ? (
      <span className="inline-flex items-center gap-1 text-success-text"><CheckCircle2 className="size-3" aria-hidden /> Available. {hostHint}</span>
    ) : slugState === "taken" ? (
      <span className="inline-flex items-center gap-1 text-error"><XCircle className="size-3" aria-hidden /> That address is taken. Try another.</span>
    ) : (
      hostHint
    );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="max-w-3xl space-y-5 rounded-lg border bg-card p-5"
    >
      {formError ? <div role="alert" className="rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">{formError}</div> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="ms-name" label="Store name" required error={errors.name}>
          <Input id="ms-name" value={v.name} onChange={set("name")} onBlur={blur("name")} disabled={off} aria-invalid={Boolean(errors.name)} aria-describedby="ms-name-msg" aria-required />
        </FormField>
        <FormField id="ms-slug" label="Store address" required={!create} optional={create} error={errors.slug} hint={create && !v.slug ? "Leave empty to make one from the name." : undefined}>
          <Input id="ms-slug" value={v.slug} onChange={set("slug")} onBlur={blur("slug")} disabled={off} aria-invalid={Boolean(errors.slug)} aria-describedby="ms-slug-msg ms-slug-state" />
          <p id="ms-slug-state" className="mt-1 min-h-4 text-xs text-muted-foreground" aria-live="polite">{slugHint}</p>
        </FormField>
      </div>

      <FormField id="ms-desc" label="Description" optional error={errors.description} hint="Up to 500 characters.">
        <Textarea id="ms-desc" rows={3} value={v.description} onChange={set("description")} onBlur={blur("description")} disabled={off} aria-invalid={Boolean(errors.description)} aria-describedby="ms-desc-msg" />
      </FormField>

      {!create ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="ms-email" label="Store email" optional error={errors.contactEmail}>
            <Input id="ms-email" type="email" value={v.contactEmail} onChange={set("contactEmail")} onBlur={blur("contactEmail")} disabled={off} aria-invalid={Boolean(errors.contactEmail)} aria-describedby="ms-email-msg" />
          </FormField>
          <FormField id="ms-phone" label="Store phone" optional error={errors.contactPhone}>
            <Input id="ms-phone" type="tel" value={v.contactPhone} onChange={set("contactPhone")} onBlur={blur("contactPhone")} disabled={off} aria-invalid={Boolean(errors.contactPhone)} aria-describedby="ms-phone-msg" />
          </FormField>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="ms-currency"
          label="Currency"
          required
          error={errors.currency}
          hint={props.currencyLocked ? "This store already has products or orders priced in this currency." : "Cannot be changed once this store has products or orders."}
        >
          <NativeSelect id="ms-currency" value={v.currency} onChange={set("currency")} disabled={off || props.currencyLocked} aria-invalid={Boolean(errors.currency)} aria-describedby="ms-currency-msg" aria-required>
            {currencies.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="ms-tz" label="Timezone" required error={errors.timezone} hint="Used for dates and analytics.">
          <NativeSelect id="ms-tz" value={v.timezone} onChange={set("timezone")} disabled={off} aria-invalid={Boolean(errors.timezone)} aria-describedby="ms-tz-msg" aria-required>
            {zones.map((z) => (
              <option key={z} value={z}>{z}</option>
            ))}
          </NativeSelect>
        </FormField>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Link href={ROUTES.stores} className={buttonVariants({ variant: "outline" })}>{create ? "Cancel" : "Back"}</Link>
        {create || props.canEdit ? (
          <Button type="submit" disabled={pending || slugState === "checking" || slugState === "invalid"}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {create ? "Create store" : "Save changes"}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

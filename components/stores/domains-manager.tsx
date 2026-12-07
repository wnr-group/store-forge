"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Copy, Globe, Loader2, RefreshCw, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "@/lib/clipboard";
import {
  addDomainAction,
  removeDomainAction,
  setPrimaryDomainAction,
  setRedirectAction,
  verifyDomainAction,
} from "@/app/(dashboard)/dashboard/stores/actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField } from "@/components/shared/form-field";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useFormErrors } from "@/lib/forms/use-form-errors";
import { domainInputSchema } from "@/lib/validations/stores";
import type { StoreDomain } from "@/services/stores.service";

type Props = {
  storeId: string;
  storeName: string;
  /** The always-working generated address, e.g. `urban-nest-zqkod2.store-forge.com`. */
  generatedHost: string;
  redirectToPrimaryDomain: boolean;
  domains: StoreDomain[];
  canManage: boolean;
};

const OWNERSHIP: Record<StoreDomain["verificationStatus"], { tone: Tone; label: string }> = {
  pending: { tone: "warning", label: "Ownership not verified" },
  failed: { tone: "danger", label: "Record not found" },
  verified: { tone: "active", label: "Ownership verified" },
};
const ROUTING: Record<StoreDomain["routingStatus"], { tone: Tone; label: string }> = {
  pending: { tone: "draft", label: "Not live yet" },
  dns_detected: { tone: "info", label: "DNS found, site not live" },
  active: { tone: "active", label: "Live" },
};

function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyText(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  };
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs" title={value}>{value}</code>
      <Button type="button" variant="ghost" size="sm" onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </Button>
    </div>
  );
}

function DnsInstructions({ d }: { d: StoreDomain }) {
  const verified = d.verificationStatus === "verified";
  return (
    <div className="space-y-4 rounded-lg border bg-muted/30 p-4 text-sm">
      <section aria-labelledby={`own-${d.id}`} className="space-y-2">
        <h4 id={`own-${d.id}`} className="font-medium">1. Prove you own the domain {verified ? <span className="text-success-text">(done)</span> : null}</h4>
        <p className="text-muted-foreground">At your DNS provider, add this TXT record. It can take a while to spread; then choose Check now.</p>
        <dl className="grid gap-2 sm:grid-cols-[5rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Type</dt>
          <dd>{d.dns.ownership.type}</dd>
          <dt className="text-muted-foreground">Name</dt>
          <dd><CopyValue label="record name" value={d.dns.ownership.name} /></dd>
          <dt className="text-muted-foreground">Value</dt>
          <dd><CopyValue label="record value" value={d.dns.ownership.value} /></dd>
        </dl>
      </section>
      <section aria-labelledby={`route-${d.id}`} className="space-y-2">
        <h4 id={`route-${d.id}`} className="font-medium">2. Point the domain at your store</h4>
        <p className="text-muted-foreground">Use an A record for a bare domain (example.com) or a CNAME record for a subdomain (www.example.com).</p>
        <dl className="grid gap-2 sm:grid-cols-[5rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">A record</dt>
          <dd><CopyValue label="A record value" value={d.dns.routing.a.value} /></dd>
          <dt className="text-muted-foreground">CNAME</dt>
          <dd><CopyValue label="CNAME value" value={d.dns.routing.cname.value} /></dd>
        </dl>
      </section>
      <section aria-labelledby={`host-${d.id}`} className="space-y-1">
        <h4 id={`host-${d.id}`} className="font-medium">3. Add the domain to the hosting project</h4>
        <p className="text-muted-foreground">{d.dns.hostingNote} Until then the domain stays “not live”, even when ownership is verified and DNS is correct.</p>
      </section>
    </div>
  );
}

/**
 * A store's custom domains. Two things are tracked separately and shown separately: OWNERSHIP (the DNS TXT record was found) and
 * ROUTING (DNS points at the host and HTTPS serves the store). A verified domain is not live until the domain is also added to the
 * hosting project; "Check now" re-reads both. Everything is decided by the API: the buttons only ask.
 */
export function DomainsManager({ storeId, storeName, generatedHost, redirectToPrimaryDomain, domains, canManage }: Props) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<StoreDomain | null>(null);
  const [redirecting, startRedirect] = useTransition();
  const { errors, formError, pending, validate, clear, fail, submit: send, reset } = useFormErrors();
  const primary = domains.find((d) => d.isPrimary);
  const primaryLive = primary?.routingStatus === "active";

  const add = () => {
    if (!validate(domainInputSchema, { domain: value })) return;
    send(async () => {
      const res = await addDomainAction(storeId, { domain: value });
      if (!res.ok) return void fail(res);
      setValue("");
      reset();
      if (res.data) setOpen(res.data.id); // show the DNS records straight away
      toast.success("Domain added. Now add the DNS record below.");
      router.refresh();
    });
  };

  const verify = async (d: StoreDomain) => {
    setBusy(`verify:${d.id}`);
    const res = await verifyDomainAction(storeId, d.id);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    if (res.data) setMessages((m) => ({ ...m, [d.id]: res.data!.message }));
    router.refresh();
  };

  const makePrimary = async (d: StoreDomain, isPrimary: boolean) => {
    setBusy(`primary:${d.id}`);
    const res = await setPrimaryDomainAction(storeId, d.id, isPrimary);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success(isPrimary ? `${d.domain} is now the primary domain` : "Primary domain cleared");
    router.refresh();
  };

  const toggleRedirect = (enabled: boolean) =>
    startRedirect(async () => {
      const res = await setRedirectAction(storeId, enabled);
      if (!res.ok) return void toast.error(res.error);
      toast.success(enabled ? "Redirect turned on" : "Redirect turned off");
      router.refresh();
    });

  return (
    <div className="max-w-3xl space-y-5">
      <section className="rounded-lg border bg-card p-4 text-sm">
        <h2 className="font-medium">Generated address</h2>
        <p className="mt-1 text-muted-foreground">
          {storeName} is always available at <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{generatedHost}</code>. It keeps working next to your own domains, as a fallback.
        </p>
      </section>

      {canManage ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="rounded-lg border bg-card p-4"
        >
          {formError && !errors.domain ? <div role="alert" className="mb-3 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">{formError}</div> : null}
          <FormField id="dom-input" label="Add a domain" error={errors.domain} hint="For example www.electronics.com or electronics.com. Do not include https:// or a port.">
            <div className="flex gap-2">
              <Input
                id="dom-input"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  clear("domain");
                }}
                disabled={pending}
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="www.electronics.com"
                aria-invalid={Boolean(errors.domain)}
                aria-describedby="dom-input-msg"
              />
              <Button type="submit" disabled={pending || !value.trim()}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : null} Add domain
              </Button>
            </div>
          </FormField>
        </form>
      ) : null}

      {domains.length === 0 ? (
        <EmptyState icon={Globe} title="No custom domains yet" description="Add a domain you own to serve this store from your own address." />
      ) : (
        <ul className="space-y-3" aria-label="Domains">
          {domains.map((d) => {
            const verified = d.verificationStatus === "verified";
            const checking = busy === `verify:${d.id}`;
            return (
              <li key={d.id} className="rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2">
                    <p className="flex items-center gap-2 break-all font-medium">
                      {d.domain}
                      {d.isPrimary ? <StatusBadge tone="info">Primary</StatusBadge> : null}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge tone={OWNERSHIP[d.verificationStatus].tone}>{OWNERSHIP[d.verificationStatus].label}</StatusBadge>
                      {verified ? <StatusBadge tone={ROUTING[d.routingStatus].tone}>{ROUTING[d.routingStatus].label}</StatusBadge> : null}
                    </div>
                    {messages[d.id] ? <p className="text-sm text-muted-foreground" role="status">{messages[d.id]}</p> : null}
                    {verified && d.routingStatus !== "active" ? (
                      <p className="text-sm text-muted-foreground">Ownership is verified, but the domain is not serving your store yet. Finish steps 2 and 3 below, then check again.</p>
                    ) : null}
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => verify(d)} disabled={busy !== null}>
                        {checking ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />} Check now
                      </Button>
                      {verified && !d.isPrimary ? (
                        <Button variant="outline" size="sm" onClick={() => makePrimary(d, true)} disabled={busy !== null}>
                          <Star aria-hidden /> Make primary
                        </Button>
                      ) : null}
                      {d.isPrimary ? (
                        <Button variant="outline" size="sm" onClick={() => makePrimary(d, false)} disabled={busy !== null}>
                          Unset primary
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(d)} aria-label={`Remove ${d.domain}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  ) : null}
                </div>
                <div className="mt-3">
                  <button type="button" className="text-sm font-medium text-primary underline-offset-2 hover:underline" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
                    {open === d.id ? "Hide DNS instructions" : "Show DNS instructions"}
                  </button>
                  {open === d.id ? <div className="mt-3"><DnsInstructions d={d} /></div> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {domains.length > 0 ? (
        <section className="flex items-start justify-between gap-4 rounded-lg border bg-card p-4">
          <div className="space-y-1 text-sm">
            <h2 className="font-medium">Redirect the generated address to the primary domain</h2>
            <p className="text-muted-foreground">
              Visitors of <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{generatedHost}</code> are sent to your primary domain.
              {redirectToPrimaryDomain && !primaryLive ? " It starts once the primary domain is verified and live, so the store never goes offline." : ""}
              {!primary ? " Set a primary domain first." : ""}
            </p>
            {redirectToPrimaryDomain && primaryLive ? <p className="inline-flex items-center gap-1 text-success-text"><CheckCircle2 className="size-4" aria-hidden /> Redirecting to {primary?.domain}</p> : null}
          </div>
          <Switch checked={redirectToPrimaryDomain} onCheckedChange={toggleRedirect} disabled={!canManage || redirecting || (!primary && !redirectToPrimaryDomain)} aria-label="Redirect the generated address to the primary domain" />
        </section>
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.domain ?? "domain"}?`}
        description="The store stops answering on this domain, and keeps working at its generated address. Remember to remove the domain from the hosting project and your DNS provider too."
        confirmLabel="Remove domain"
        successMessage="Domain removed"
        onConfirm={async () => {
          const res = await removeDomainAction(storeId, removing!.id);
          if (res.ok) router.refresh();
          return res;
        }}
      />
    </div>
  );
}

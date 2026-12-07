"use client";

import { CreditCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/admin/format";
import { useInvoiceCheckout } from "./use-invoice-checkout";

/**
 * Pays one Kanova Store invoice with Razorpay Checkout (see `useInvoiceCheckout`: the server prices and verifies; this only opens the
 * widget and hands Razorpay's values back).
 */
export function PayInvoiceButton({ invoiceId, number, totalMinor, currency, label }: { invoiceId: string; number: string; totalMinor: number; currency: string; label?: string }) {
  const { pay, busy, error } = useInvoiceCheckout();
  return (
    <div className="space-y-1">
      <Button type="button" onClick={() => void pay(invoiceId, number)} disabled={busy} aria-label={`Pay invoice ${number}`}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <CreditCard aria-hidden />} {label ?? `Pay ${money(totalMinor, currency)}`}
      </Button>
      {error ? <p role="alert" className="text-sm text-error">{error}</p> : null}
    </div>
  );
}

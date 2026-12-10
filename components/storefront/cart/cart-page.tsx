"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ShoppingBag, Trash2 } from "lucide-react";
import { StoreLink as Link } from "@/components/storefront/store-link";
import { formatBagPrice } from "@/lib/cart/format";
import { wordingOf } from "@/lib/storefront/wording";
import { publicImageUrl } from "@/lib/storage/paths";
import { cn } from "@/lib/utils";
import type { SectionProps } from "../engine/looks";
import { useOptionalCart } from "./cart-provider";
import { CartRecovery } from "./cart-recovery";
import { CheckoutButton } from "./cart-drawer";
import { QtyStepper } from "./qty-stepper";
import { pageStyle, TITLE, TITLE_STYLE } from "../checkout/checkout-ui";

const DISPLAY = { fontFamily: "var(--sf-font-heading)", fontWeight: "var(--sf-font-heading-weight, 500)" } as const;
const MUTED = "text-[color:var(--sf-color-muted)]";
const SHELL = "mx-auto w-full max-w-[var(--sf-page-width,96rem)] px-5 md:px-10";
const PANEL = "rounded-[var(--pg-panel-radius,0px)] border border-border bg-white shadow-[var(--pg-panel-shadow,none)]";

/**
 * The bag page: breadcrumb, a large serif title with the item count under a hairline, the lines as cards on the left and a
 * sticky order summary on the right. On phones the summary sits under the lines and a bar at the foot keeps the total and the
 * checkout button in reach. Lines are the shopper's own browser cart for THIS store; on opening, they are re-checked against
 * the store's live products, so a removed product or a changed price shows up here and not at checkout.
 */
export function CartPageSection({ context, sectionId }: SectionProps) {
  const wording = wordingOf(context.theme);
  const cart = useOptionalCart();
  const [notice, setNotice] = useState<string | null>(null);
  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};

  const ready = cart?.ready ?? false;
  const hasLines = (cart?.lines.length ?? 0) > 0;
  const revalidate = cart?.revalidate;
  const checked = useRef(false);
  useEffect(() => {
    // Once per visit, as soon as the saved bag has been read.
    if (checked.current || !ready || !hasLines || !revalidate || isPreview) return;
    checked.current = true;
    void revalidate().then((result) => {
      if (!result) return;
      const parts: string[] = [];
      if (result.removed.length > 0) parts.push(`${result.removed.join(", ")} ${result.removed.length === 1 ? "is" : "are"} no longer available and ${result.removed.length === 1 ? "was" : "were"} removed from your bag.`);
      if (result.priceChanged.length > 0) parts.push(`The price of ${result.priceChanged.join(", ")} has changed.`);
      setNotice(parts.length > 0 ? parts.join(" ") : null);
    });
  }, [ready, hasLines, revalidate, isPreview]);

  if (!cart) return null;
  const { lines } = cart;
  const recovery = isPreview ? null : <CartRecovery />;
  const currency = cart.currency;
  const itemWord = cart.count === 1 ? "item" : "items";

  return (
    <section className={cn(SHELL, "pb-32 pt-8 md:pb-24 md:pt-12 lg:pb-28")} style={pageStyle(context.theme)} {...sfProps}>
      <nav aria-label="Breadcrumb" className={cn("text-[12px] [text-transform:var(--pg-label-case,uppercase)] tracking-[var(--pg-label-track,0.16em)]", MUTED)}>
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/" className="transition-colors hover:text-foreground">
              Home
            </Link>
          </li>
          <li aria-hidden className="opacity-50">
            /
          </li>
          <li aria-current="page" className="text-foreground">
            Your bag
          </li>
        </ol>
      </nav>

      <header className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-border pb-6 md:mt-7 md:pb-8">
        <h1 className={TITLE} style={TITLE_STYLE}>
          Your bag
        </h1>
        {ready && hasLines ? (
          <p className={cn("pb-1 text-[14px]", MUTED)}>
            {cart.count} {itemWord}
          </p>
        ) : null}
      </header>

      {recovery}

      {notice ? (
        <p role="status" className={cn(PANEL, "mt-6 px-4 py-3 text-[15px] text-foreground")}>
          {notice}
        </p>
      ) : null}

      {!ready ? (
        <div className="grid gap-8 pt-8 md:pt-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-14" aria-busy="true" aria-label="Loading your bag">
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-[var(--pg-panel-radius,0px)] bg-secondary/60" />
            <div className="h-40 animate-pulse rounded-[var(--pg-panel-radius,0px)] bg-secondary/60" />
          </div>
          <div className="hidden h-80 animate-pulse rounded-[var(--pg-panel-radius,0px)] bg-secondary/60 lg:block" />
        </div>
      ) : lines.length === 0 ? (
        <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-16 text-center md:py-28">
          <span className="flex size-16 items-center justify-center rounded-full border border-border bg-white text-[color:var(--sf-color-muted)]">
            <ShoppingBag className="size-6" strokeWidth={1.25} aria-hidden />
          </span>
          <p className="text-[1.75rem] leading-tight md:text-[2.25rem]" style={DISPLAY}>
            {wording.emptyCartTitle}
          </p>
          <p className={cn("text-[16px] leading-7", MUTED)}>{wording.emptyCartMessage}</p>
          <Link href="/products" className="mt-2 inline-flex h-12 items-center rounded-[var(--pg-btn-radius,9999px)] bg-primary px-8 text-[16px] font-medium text-primary-foreground transition-colors hover:bg-[var(--primary-hover,var(--primary))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            Continue shopping
          </Link>
          <Link href="/orders" className="text-[13px] font-medium [text-transform:var(--pg-label-case,uppercase)] tracking-[var(--pg-label-track,0.16em)] underline underline-offset-4 decoration-border hover:decoration-foreground">
            Track an order
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-8 pt-8 md:pt-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-14">
          <div>
            <ul className="border-b border-border">
              {lines.map((line) => {
                const img = publicImageUrl(line.imagePath);
                const href = `/products/${line.productSlug}`;
                const meta = [line.variantTitle, `${formatBagPrice(line.unitPriceMinor, currency)} each`].filter(Boolean).join(" · ");
                return (
                  <li key={line.key} className="flex gap-4 border-t border-border py-6 sm:gap-6 sm:py-7">
                    <Link href={href} tabIndex={-1} aria-hidden className="group relative block aspect-[3/4] w-24 shrink-0 self-start overflow-hidden bg-secondary sm:w-32 md:w-36">
                      {img ? <Image src={img} alt="" fill sizes="(min-width: 768px) 144px, (min-width: 640px) 128px, 96px" className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" /> : null}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-4">
                        <Link href={href} className="min-w-0 text-[1.125rem] leading-[1.25] hover:underline md:text-[1.35rem]" style={DISPLAY}>
                          {line.name}
                        </Link>
                        <p className="shrink-0 text-[1.0625rem] tabular-nums md:text-[1.2rem]">{formatBagPrice(line.unitPriceMinor * line.quantity, currency)}</p>
                      </div>
                      <p className={cn("mt-1.5 text-[14px]", MUTED)}>{meta}</p>
                      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-5">
                        <QtyStepper pill value={line.quantity} onChange={(n) => cart.setQuantity(line.key, n)} label={line.name} />
                        <button type="button" onClick={() => cart.remove(line.key)} aria-label={`Remove ${line.name}`} className={cn("sf-hit inline-flex items-center gap-2 text-[14px] transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary", MUTED)}>
                          <Trash2 className="size-4" strokeWidth={1.5} aria-hidden />
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3">
              <Link href="/products" className="text-[13px] font-medium [text-transform:var(--pg-label-case,uppercase)] tracking-[var(--pg-label-track,0.16em)] text-foreground underline underline-offset-4 decoration-border transition-colors hover:decoration-foreground">
                Continue shopping
              </Link>
              <Link href="/orders" className="text-[13px] font-medium [text-transform:var(--pg-label-case,uppercase)] tracking-[var(--pg-label-track,0.16em)] text-[color:var(--sf-color-muted)] underline underline-offset-4 decoration-border transition-colors hover:text-foreground hover:decoration-foreground">
                Your orders
              </Link>
            </div>
          </div>

          <aside aria-label="Order summary" className="rounded-[var(--pg-panel-radius,0px)] border border-border bg-secondary/40 p-6 sm:p-8 lg:sticky lg:top-28">
            <h2 className="text-[1.5rem] leading-tight" style={DISPLAY}>
              Order summary
            </h2>
            <dl className="mt-6 grid gap-3 text-[15px]">
              <div className="flex justify-between gap-4">
                <dt className={MUTED}>
                  Items ({cart.count})
                </dt>
                <dd className="tabular-nums">{formatBagPrice(cart.subtotalMinor, currency)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className={MUTED}>Delivery</dt>
                <dd>Calculated at checkout</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className={MUTED}>GST</dt>
                <dd>Calculated at checkout</dd>
              </div>
            </dl>
            <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-border pt-5">
              <span className="text-[1.0625rem] font-medium">Subtotal</span>
              <span className="text-[1.3rem] font-medium tabular-nums">{formatBagPrice(cart.subtotalMinor, currency)}</span>
            </div>
            <CheckoutButton className="mt-6 !h-14 !rounded-full !text-[15px]" />
            <p className={cn("mt-4 text-[13px] leading-5", MUTED)}>Delivery, GST and any payment charges are added at checkout.</p>
          </aside>
        </div>
      )}

      {ready && hasLines ? (
        // Phones: the total and the checkout button stay in reach while the lines scroll.
        <div data-sf-buy-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden" style={pageStyle(context.theme)}>
          <div className="mx-auto flex max-w-xl items-center gap-4">
            <div className="shrink-0">
              <p className={cn("text-[11px] [text-transform:var(--pg-label-case,uppercase)] tracking-[var(--pg-label-track,0.16em)]", MUTED)}>Total</p>
              <p className="text-[1.15rem] leading-tight tabular-nums" style={DISPLAY}>
                {formatBagPrice(cart.subtotalMinor, currency)}
              </p>
            </div>
            <CheckoutButton className="min-w-0 flex-1" />
          </div>
        </div>
      ) : null}
    </section>
  );
}

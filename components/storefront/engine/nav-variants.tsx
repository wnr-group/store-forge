"use client";

import { useEffect, useState } from "react";
import { StoreLink as Link, useStorePathname } from "@/components/storefront/store-link";
import { ArrowRight, Heart, Menu, Search, ShoppingCart, X } from "lucide-react";
import { SearchButton, SearchField } from "@/components/storefront/search-overlay";
import { AccountMenu } from "@/components/storefront/account-menu";
import { useOptionalCart } from "@/components/storefront/cart/cart-provider";
import { useOptionalWishlist } from "@/components/storefront/wishlist/wishlist-provider";
import { cn } from "@/lib/utils";
import { navStyleOf } from "@/lib/templates/nav-style";
import type { RenderContext } from "./types";
import type { ComponentNode } from "@/lib/templates/document";
import { LogoLink, LogoLockup, LogoPicture, imageLogoStyle, readLogo } from "./logo";
import { blockMarkers } from "./markers";
import { HeaderPartsStyle } from "./header-parts";
import { CONTAINER, resolveImage } from "./ui";

type Props = { node: ComponentNode; context: RenderContext; sectionId?: string };
type Item = { id: string; label: string; url: string };

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/**
 * The shared navbar layouts a merchant can give any theme (`navStyle` on the header section): "pill", "scroll" and "classic".
 * They draw from the theme's own tokens (colours, heading font, radius), read the same menu blocks as every header, and
 * honour the same header-part switches (search, cart, account, wishlist), so they work on every look.
 * The first "button" block of the menu is the call-to-action; the "link" blocks are the menu.
 */
export function NavVariantHeader({ node, context, sectionId }: Props) {
  const style = navStyleOf(node.settings);
  const store = context.store;
  const logoWidth = (node.settings?.logoWidth as number) ?? 120;
  const sticky = Boolean(node.settings?.sticky ?? true);
  const showSeparator = Boolean(node.settings?.showSeparator ?? true);
  const menuAlignment = (node.settings?.menuAlignment as string) ?? "left";
  const addWishlist = node.settings?.addWishlist === true;

  const blocks = node.blocks ?? {};
  const items: (Item & { isButton: boolean })[] = (node.block_order ?? Object.keys(blocks)).flatMap((id): (Item & { isButton: boolean })[] => {
    const b = blocks[id];
    if (!b || (b.disabled && context.mode === "public")) return [];
    if (b.type === "link") return [{ id, label: String(b.settings?.label ?? "Link"), url: String(b.settings?.url ?? "/") || "/", isButton: false }];
    if (b.type === "button") return [{ id, label: String(b.settings?.label ?? "Shop now"), url: String(b.settings?.link ?? "/") || "/", isButton: true }];
    return [];
  });
  const links: Item[] = items.filter((i) => !i.isButton);
  const cta = items.find((i) => i.isButton);

  const isPreview = context.mode === "preview" || context.mode === "editor";
  const sfProps = isPreview && sectionId ? { "data-sf-section": sectionId } : {};
  const pathname = useStorePathname();
  const cart = useOptionalCart();
  const wishlist = useOptionalWishlist();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // A new page closes the phone menu: the header stays mounted while the route changes.
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Only the "scroll" layout reacts to the page scrolling.
  useEffect(() => {
    if (style !== "scroll") return;
    const onScroll = () => setScrolled((was) => (was ? window.scrollY > 4 : window.scrollY > 40));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [style]);

  const logoSrc = resolveImage(node.settings?.logoImage).url ?? resolveImage(store.logo_path).url;
  const logo = readLogo(node.settings, store.name);
  const mobileSrc = resolveImage(node.settings?.logoMobileImage).url;
  const cartCount = cart?.ready ? cart.count : 0;
  const wishCount = wishlist?.ready ? wishlist.count : 0;
  const compact = style === "scroll" && scrolled;

  const mark = (
    <LogoLink logo={logo} aria-label={store.name} title={store.name} className={cn("flex min-w-0 shrink-0 items-center gap-2 rounded-md", FOCUS)}>
      {logo.type !== "image" ? (
        <LogoLockup logo={logo} src={logoSrc} width={logoWidth} imageClassName="h-8 object-contain object-left lg:h-9" textClassName="max-w-[14rem] truncate text-lg font-semibold tracking-tight text-foreground lg:text-xl" textStyle={{ fontFamily: "var(--sf-font-heading, inherit)" }} />
      ) : logoSrc ? (
        <LogoPicture src={logoSrc} mobileSrc={mobileSrc} alt={store.name} width={logoWidth} height={40} className="h-8 object-contain object-left lg:h-9" style={imageLogoStyle(logo, logoWidth)} />
      ) : (
        <span className="truncate text-lg font-semibold tracking-tight text-foreground lg:text-xl" style={{ fontFamily: "var(--sf-font-heading, inherit)" }}>{store.name}</span>
      )}
    </LogoLink>
  );

  const iconBtn = cn("relative inline-flex size-10 items-center justify-center rounded-full text-foreground/80 transition-colors duration-200 hover:bg-muted hover:text-foreground", FOCUS);
  const badge = "absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground";

  const cartButton = cart ? (
    <button type="button" data-sf-part="cart" onClick={cart.openDrawer} aria-label={cartCount > 0 ? `Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}` : "Cart"} className={iconBtn}>
      <ShoppingCart className="size-5" strokeWidth={1.6} aria-hidden />
      {cartCount > 0 ? <span aria-hidden className={badge}>{cartCount > 99 ? "99+" : cartCount}</span> : null}
    </button>
  ) : null;

  const wishlistLink = wishlist && addWishlist ? (
    <Link data-sf-part="wishlist" href="/wishlist" prefetch={false} aria-label={wishCount > 0 ? `Wishlist, ${wishCount} ${wishCount === 1 ? "item" : "items"}` : "Wishlist"} className={iconBtn}>
      <Heart className="size-5" strokeWidth={1.6} aria-hidden />
      {wishCount > 0 ? <span aria-hidden className={badge}>{wishCount > 99 ? "99+" : wishCount}</span> : null}
    </Link>
  ) : null;

  const account = (
    <span data-sf-part="account" className="contents">
      <AccountMenu storeSlug={String(store.slug ?? "")} className={iconBtn} />
    </span>
  );

  const searchIcon = (
    <span data-sf-part="search" className="contents">
      <SearchButton className={iconBtn}>
        <Search className="size-5" strokeWidth={1.6} aria-hidden />
      </SearchButton>
    </span>
  );

  const isOn = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  const linkMarks = (it: Item) => blockMarkers(it.id, isPreview, node.blocks?.[it.id]);

  const toggle = links.length > 0 || cta ? (
    <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="storefront-menu" onClick={() => setOpen((v) => !v)} className={cn(iconBtn, "md:hidden")}>
      {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
    </button>
  ) : null;

  const ctaButton = cta ? (
    <Link href={cta.url} {...linkMarks(cta)} className={cn("group hidden items-center gap-2.5 whitespace-nowrap rounded-full bg-gradient-to-r from-primary to-[color-mix(in_srgb,var(--primary)_55%,var(--foreground))] py-1.5 pl-5 pr-1.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 md:inline-flex", FOCUS)}>
      {cta.label}
      <span className="grid size-7 place-items-center rounded-full bg-background text-foreground transition-transform duration-200 group-hover:translate-x-0.5">
        <ArrowRight className="size-3.5" strokeWidth={2} aria-hidden />
      </span>
    </Link>
  ) : null;

  // ---- Pill menu: logo | links in a rounded pill | icons + call-to-action ------------------------------------------
  if (style === "pill") {
    return (
      <header className={cn("z-40 bg-background", sticky && "sticky top-0", showSeparator && "border-b border-border")} {...sfProps}>
        <HeaderPartsStyle settings={node.settings} />
        <div className={cn(CONTAINER, "relative flex h-16 items-center justify-between gap-4 lg:h-[72px]")}>
          {mark}
          {links.length > 0 ? (
            <nav aria-label="Main" className={cn("hidden items-center gap-1 rounded-full border border-border bg-muted/60 p-1 md:flex", menuAlignment === "center" ? "md:absolute md:left-1/2 md:-translate-x-1/2" : menuAlignment === "right" ? "md:ml-auto" : "md:ml-6 lg:ml-10")}>
              {links.map((l) => (
                <Link key={l.id} href={l.url} {...linkMarks(l)} aria-current={isOn(l.url) ? "page" : undefined} className={cn("rounded-full px-4 py-1.5 text-sm transition-colors", isOn(l.url) ? "border border-border bg-background font-medium text-foreground shadow-sm" : "border border-transparent text-foreground/60 hover:text-foreground", FOCUS)}>
                  {l.label}
                </Link>
              ))}
            </nav>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {searchIcon}
            {wishlistLink}
            {account}
            {cartButton}
            {ctaButton ? <span className="ml-2 hidden md:block">{ctaButton}</span> : null}
            {toggle}
          </div>
        </div>
        <MobileMenu open={open} links={links} cta={cta} linkMarks={linkMarks} isOn={isOn} onClose={() => setOpen(false)} />
      </header>
    );
  }

  // ---- Editorial, shrinks on scroll: logo centred above a ruled row of links; once scrolled it folds into one frosted bar --
  if (style === "scroll") {
    const sideIcons = (
      <>
        {searchIcon}
        {wishlistLink}
      </>
    );
    return (
      <header className={cn("z-40 transition-[background-color,box-shadow,backdrop-filter] duration-500 motion-reduce:transition-none", sticky && "sticky top-0", compact ? "bg-background/80 shadow-[0_8px_30px_-18px_rgb(0_0_0/0.4)] backdrop-blur-lg" : cn("bg-background", showSeparator && "border-b border-border"))} {...sfProps}>
        <HeaderPartsStyle settings={node.settings} />
        <div className={cn(CONTAINER, "grid items-center gap-x-4 transition-[padding] duration-500 motion-reduce:transition-none", compact ? "grid-cols-[auto_1fr_auto] py-2.5" : "grid-cols-[auto_1fr_auto] py-3 md:grid-cols-[1fr_auto_1fr] md:py-5")}>
          {!compact ? <div className="hidden items-center gap-0.5 md:flex">{sideIcons}</div> : null}
          <div className={cn(!compact && "md:col-start-2 md:row-start-1 md:justify-self-center")}>{mark}</div>
          {links.length > 0 ? (
            <nav aria-label="Main" className={cn("hidden items-center md:flex", compact ? "justify-center gap-7 lg:gap-9" : "col-span-3 row-start-2 mt-4 justify-center gap-10 border-t border-border/70 pt-3.5")}>
              {links.map((l) => (
                <Link key={l.id} href={l.url} {...linkMarks(l)} aria-current={isOn(l.url) ? "page" : undefined} className={cn("group relative py-1 text-[13px] font-medium uppercase tracking-[0.14em] text-foreground/70 transition-colors hover:text-foreground", isOn(l.url) && "text-foreground", FOCUS)}>
                  {l.label}
                  <span aria-hidden className={cn("absolute inset-x-0 -bottom-0.5 h-px origin-left bg-current transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none", isOn(l.url) ? "scale-x-100" : "scale-x-0")} />
                </Link>
              ))}
            </nav>
          ) : (
            <span aria-hidden />
          )}
          <div className={cn("flex items-center justify-self-end gap-0.5", !compact && "md:col-start-3 md:row-start-1")}>
            <span className={cn("contents", !compact && "md:hidden")}>{sideIcons}</span>
            {account}
            {cartButton}
            {cta ? (
              <Link href={cta.url} {...linkMarks(cta)} className={cn("ml-3 hidden whitespace-nowrap rounded-none border border-foreground bg-foreground px-6 py-2.5 text-[13px] font-medium uppercase tracking-[0.12em] text-background transition-colors hover:bg-transparent hover:text-foreground md:inline-block", FOCUS)}>
                {cta.label}
              </Link>
            ) : null}
            {toggle}
          </div>
        </div>
        <MobileMenu open={open} links={links} cta={cta} linkMarks={linkMarks} isOn={isOn} onClose={() => setOpen(false)} />
      </header>
    );
  }

  // ---- Marketplace, two tiers: logo + wide search + labelled account/cart, over a tinted strip of links --------------------
  return (
    <header className={cn("z-40 bg-background", sticky && "sticky top-0", showSeparator && "border-b border-border")} {...sfProps}>
      <HeaderPartsStyle settings={node.settings} />
      <div className={cn(CONTAINER, "flex h-16 items-center gap-4 lg:h-[76px] lg:gap-8")}>
        {mark}
        <span data-sf-part="search" className="contents">
          <div className="hidden min-w-0 flex-1 md:block md:max-w-xl lg:mx-auto lg:max-w-2xl"><SearchField className="w-full [&_form]:h-11 [&_form]:bg-muted/60 [&_form]:border-transparent" /></div>
          <SearchButton className={cn(iconBtn, "ml-auto md:hidden")}>
            <Search className="size-5" strokeWidth={1.6} aria-hidden />
          </SearchButton>
        </span>
        <div className="flex items-center gap-1 md:ml-auto">
          {wishlistLink}
          {account}
          {cart ? (
            <button type="button" data-sf-part="cart" onClick={cart.openDrawer} aria-label={cartCount > 0 ? `Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}` : "Cart"} className={cn("relative ml-1 inline-flex h-10 items-center gap-2 rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 md:px-4", FOCUS)}>
              <ShoppingCart className="size-[18px]" strokeWidth={1.8} aria-hidden />
              <span className="hidden md:inline">Cart</span>
              <span aria-hidden className="grid h-5 min-w-5 place-items-center rounded-full bg-background px-1 text-[11px] font-semibold leading-none text-foreground">{cartCount > 99 ? "99+" : cartCount}</span>
            </button>
          ) : null}
          {toggle}
        </div>
      </div>
      {links.length > 0 || cta ? (
        <div className="hidden border-t border-border bg-muted/50 md:block">
          <div className={cn(CONTAINER, "flex h-11 items-center justify-between gap-6")}>
            <nav aria-label="Main" className="flex h-full items-center gap-7">
              {links.map((l) => (
                <Link key={l.id} href={l.url} {...linkMarks(l)} aria-current={isOn(l.url) ? "page" : undefined} className={cn("relative flex h-full items-center text-sm transition-colors", isOn(l.url) ? "font-semibold text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-primary" : "text-foreground/70 hover:text-foreground", FOCUS)}>
                  {l.label}
                </Link>
              ))}
            </nav>
            {cta ? (
              <Link href={cta.url} {...linkMarks(cta)} className={cn("group inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary", FOCUS)}>
                {cta.label}
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      <MobileMenu open={open} links={links} cta={cta} linkMarks={linkMarks} isOn={isOn} onClose={() => setOpen(false)} />
    </header>
  );
}

/** The phone menu all three layouts share: a panel under the bar with the links and the call-to-action. */
function MobileMenu({ open, links, cta, linkMarks, isOn, onClose }: { open: boolean; links: Item[]; cta?: Item; linkMarks: (i: Item) => Record<string, string>; isOn: (href: string) => boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <nav id="storefront-menu" aria-label="Main" className={cn("md:hidden", "border-t border-border bg-background shadow-md")} onClick={onClose}>
      <div className={cn(CONTAINER, "flex flex-col gap-1 py-3")}>
        {links.map((l) => (
          <Link key={l.id} href={l.url} {...linkMarks(l)} aria-current={isOn(l.url) ? "page" : undefined} className={cn("rounded-lg px-4 py-2.5 text-sm", isOn(l.url) ? "bg-muted font-medium text-foreground" : "text-foreground/70 hover:bg-muted", FOCUS)}>
            {l.label}
          </Link>
        ))}
        {cta ? (
          <Link href={cta.url} {...linkMarks(cta)} className={cn("mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground", FOCUS)}>
            {cta.label}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

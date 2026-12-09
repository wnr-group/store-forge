"use client";

import { useEffect, useState } from "react";
import { StoreLink as Link, useStorePathname } from "@/components/storefront/store-link";
import { ArrowRight, Heart, Menu, Search, ShoppingBag, X } from "lucide-react";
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
    const onScroll = () => setScrolled(window.scrollY > 12);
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
      <ShoppingBag className="size-5" strokeWidth={1.6} aria-hidden />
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

  // ---- Shrinks on scroll: roomy at the top, compact and frosted once the page scrolls --------------------------------
  if (style === "scroll") {
    return (
      <header className={cn("z-40 transition-[background-color,box-shadow,backdrop-filter] duration-500 motion-reduce:transition-none", sticky && "sticky top-0", compact ? "bg-background/80 shadow-md backdrop-blur-lg" : cn("bg-background", showSeparator && "border-b border-border"))} {...sfProps}>
        <HeaderPartsStyle settings={node.settings} />
        <div className={cn(CONTAINER, "flex items-center justify-between gap-4 transition-[padding] duration-500 motion-reduce:transition-none", compact ? "py-2.5 md:py-3" : "py-4 md:py-6")}>
          {mark}
          {links.length > 0 ? (
            <nav aria-label="Main" className={cn("hidden items-center gap-5 md:flex lg:gap-8", menuAlignment === "center" ? "mx-auto" : menuAlignment === "right" ? "ml-auto" : "mr-auto md:ml-8")}>
              {links.map((l) => (
                <Link key={l.id} href={l.url} {...linkMarks(l)} aria-current={isOn(l.url) ? "page" : undefined} className={cn("group flex flex-col gap-0.5 text-sm text-foreground/80 transition-colors hover:text-foreground", FOCUS)}>
                  {l.label}
                  <span aria-hidden className={cn("h-0.5 bg-current transition-all duration-300 group-hover:w-full motion-reduce:transition-none", isOn(l.url) ? "w-full" : "w-0")} />
                </Link>
              ))}
            </nav>
          ) : (
            <span className="mr-auto" />
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
            {searchIcon}
            {wishlistLink}
            {account}
            {cartButton}
            {cta ? (
              <Link href={cta.url} {...linkMarks(cta)} className={cn("ml-3 hidden whitespace-nowrap rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-85 md:inline-block", FOCUS)}>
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

  // ---- Classic with search: logo | links + search field + cart count + sign-in ---------------------------------------
  return (
    <header className={cn("z-40 bg-background", sticky && "sticky top-0", showSeparator && "border-b border-border")} {...sfProps}>
      <HeaderPartsStyle settings={node.settings} />
      <div className={cn(CONTAINER, "flex h-16 items-center justify-between gap-4 lg:h-[72px]")}>
        {mark}
        <div className="ml-auto flex items-center gap-5 lg:gap-8">
          {links.length > 0 ? (
            <nav aria-label="Main" className="hidden items-center gap-6 md:flex lg:gap-8">
              {links.map((l) => (
                <Link key={l.id} href={l.url} {...linkMarks(l)} aria-current={isOn(l.url) ? "page" : undefined} className={cn("text-sm transition-colors", isOn(l.url) ? "font-medium text-foreground" : "text-foreground/70 hover:text-foreground", FOCUS)}>
                  {l.label}
                </Link>
              ))}
            </nav>
          ) : null}
          <span data-sf-part="search" className="contents">
            <SearchField className="hidden w-52 lg:block xl:w-64" />
            <SearchButton className={cn(iconBtn, "lg:hidden")}>
              <Search className="size-5" strokeWidth={1.6} aria-hidden />
            </SearchButton>
          </span>
          <div className="flex items-center gap-1">
            {wishlistLink}
            {cartButton}
            {account}
            {cta ? (
              <Link href={cta.url} {...linkMarks(cta)} className={cn("ml-2 hidden whitespace-nowrap rounded-full bg-primary px-7 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--primary-hover,var(--primary))] hover:opacity-95 md:inline-block", FOCUS)}>
                {cta.label}
              </Link>
            ) : null}
            {toggle}
          </div>
        </div>
      </div>
      <MobileMenu open={open} links={links} cta={cta} linkMarks={linkMarks} isOn={isOn} onClose={() => setOpen(false)} />
    </header>
  );
}

/** The phone menu all three layouts share: a panel under the bar with the links and the call-to-action. */
function MobileMenu({ open, links, cta, linkMarks, isOn, onClose }: { open: boolean; links: Item[]; cta?: Item; linkMarks: (i: Item) => Record<string, string>; isOn: (href: string) => boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <nav id="storefront-menu" aria-label="Main" className="border-t border-border bg-background shadow-md md:hidden" onClick={onClose}>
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

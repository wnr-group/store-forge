"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TemplateRenderer } from "@/components/storefront/engine/renderer";
import type { RenderMode } from "@/components/storefront/engine/types";
import { themeTargetAt, type ThemeTarget } from "@/lib/editor/theme-target";
import type { TemplateDocument } from "@/lib/templates/document";
import type { PreviewStoreData } from "@/lib/themes/types";
import { cn } from "@/lib/utils";
import { isHeaderPart } from "@/lib/editor/parts";
import { historyShortcut, isTextEntry } from "@/lib/themes/editor/shortcuts";
import { SelectionOverlay, type CardTools, type ElementTools, type Pick, type PressPoint } from "./selection-overlay";
import { beginInlineEdit, canEditInPlace, textNodeUnderPointer } from "./inline-edit";

export type Device = "desktop" | "tablet" | "mobile";
export const DEVICE_WIDTH: Record<Device, number> = { desktop: 1280, tablet: 820, mobile: 390 };

/** `texts`: the text of the clicked element and of its text-bearing ancestors, innermost first. */
export type ClickTarget = { sectionId: string; blockId?: string; /** A part of a header (logo, search, account, cart, wishlist) the click landed on. */ part?: string; texts?: string[]; image?: string; /** The exact piece of text under the pointer. */ text?: string; /** The product card under the pointer: its position among the cards of the section. */ card?: number; /** The address (slug) of that card's product. */ product?: string; /** The id of that card's collection. */ collection?: string };

/** The text node under the pointer (one word group, as the page draws it), or undefined when the click is not on text. */
function textUnderPointer(event: React.MouseEvent, target: HTMLElement): string | undefined {
  const doc = target.ownerDocument as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const node = doc.caretPositionFromPoint?.(event.clientX, event.clientY)?.offsetNode ?? doc.caretRangeFromPoint?.(event.clientX, event.clientY)?.startContainer ?? null;
  if (node && node.nodeType === Node.TEXT_NODE && target.contains(node)) return (node as Text).data.trim().slice(0, 300) || undefined;
  const own = target.children.length === 0 ? target.textContent?.trim() : undefined;
  return own ? own.slice(0, 300) : undefined;
}

/** The picture a clicked `<img>` shows, as a storage path or theme asset name (the optimiser's wrapper url is unwrapped). */
function imageSource(img: HTMLImageElement | null): string | undefined {
  const src = img?.getAttribute("src");
  if (!src) return undefined;
  try {
    const wrapped = new URL(src, "http://x").searchParams.get("url");
    return wrapped ?? src;
  } catch {
    return src;
  }
}

type Groups = { header?: TemplateDocument | null; footer?: TemplateDocument | null; announcement?: TemplateDocument | null };

export type ThemeFrameProps = {
  document: TemplateDocument;
  theme?: Record<string, unknown> | null;
  groups?: Groups;
  data: PreviewStoreData;
  device?: Device;
  mode?: RenderMode;
  /** Shows at most this many pixels of the page (for gallery thumbnails). */
  cropHeight?: number;
  /** Section or block clicks, in editor mode. `text` and `image` say what was under the pointer, to find the setting behind it. */
  onSelect?: (target: ClickTarget) => void;
  /** Inspector on: a click on something that stands for a theme-wide setting (the bag drawer, a card's Add to bag button). */
  onThemeTarget?: (target: ThemeTarget) => void;
  /** Double click on a link, in editor mode: the link's address. */
  onNavigate?: (href: string) => void;
  /** Inspector on: double-clicking text edits it in place; this receives the old and new words once the merchant is done. */
  onEditText?: (edit: { sectionId: string; blockId?: string; original: string; value: string }) => void;
  /** Double-clicked text that is made of several parts and cannot be edited in place. */
  onEditBlocked?: () => void;
  /** Inspector on (default): a click selects what is under the pointer. Off: the page behaves like the live store, and a click on a link opens the page it leads to. */
  inspector?: boolean;
  /** What the selected element can do from the preview (move, duplicate, copy, hide, remove). */
  elementTools?: ElementTools | null;
  selectedSectionId?: string | null;
  /** The part of a header selected on its own (logo, search, account, cart, wishlist). */
  selectedPart?: string | null;
  /** The selected block inside that section, outlined instead of the section. */
  selectedBlockId?: string | null;
  /** The name shown on the tag of a selected or hovered element ("Hero", "Heading" ...). */
  labelFor?: (pick: { sectionId: string; blockId?: string }) => string;
  /** A fixed scale (1 = 100%). Without it the page is scaled to fit the space. */
  zoom?: number | null;
  /** The product card picked on the page and the menu (+) that adds or removes its elements. */
  cardTools?: CardTools | null;
  /** The product or collection a product or collection page shows. */
  resource?: Record<string, unknown>;
  className?: string;
};

const TEXT_TAGS = "h1,h2,h3,h4,h5,h6,p,a,button,span,li,label,blockquote,dt,dd";

const BLANK_PAGE = "<!doctype html><html><head></head><body></body></html>";

/**
 * A device screen: an iframe exactly `width` CSS pixels wide, with the dashboard's own stylesheets copied in, and `children`
 * rendered into it through a portal (so they keep the dashboard's React context). Tailwind's responsive rules (sm:, lg:, ...)
 * follow the width of the window they run in, so only inside a real window of the device's width does a "mobile" preview lay
 * out as the mobile site. The iframe is the device viewport: it scrolls inside, and its scrollbar is hidden so the page gets
 * the full width it is meant to have.
 */
function DeviceScreen({ width, height, scale, left, children }: { width: number; height: number; scale: number; left: number; children: React.ReactNode }) {
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  const setup = (event: React.SyntheticEvent<HTMLIFrameElement>) => {
    const doc = event.currentTarget.contentDocument;
    if (!doc || doc.getElementById("sf-screen-root")) return;
    // A key pressed while the preview has focus stays inside this frame. Undo and redo are handled by the editor's window,
    // so pass those shortcuts on (unless text is being typed in the preview, which keeps its own undo).
    doc.addEventListener("keydown", (e) => {
      if (!historyShortcut(e) || isTextEntry(e.target)) return;
      e.preventDefault();
      window.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, cancelable: true }));
    });
    const meta = doc.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1";
    doc.head.appendChild(meta);
    const hide = doc.createElement("style");
    hide.textContent = "html{scrollbar-width:none}::-webkit-scrollbar{display:none}body{margin:0}";
    doc.head.appendChild(hide);
    const loaded: Promise<void>[] = [];
    window.document.head.querySelectorAll("link[rel='stylesheet'], style").forEach((node) => {
      const copy = node.cloneNode(true);
      if (node instanceof HTMLLinkElement) loaded.push(new Promise<void>((resolve) => { copy.addEventListener("load", () => resolve()); copy.addEventListener("error", () => resolve()); }));
      doc.head.appendChild(copy);
    });
    doc.documentElement.className = window.document.documentElement.className;
    doc.body.className = window.document.body.className;
    const root = doc.createElement("div");
    root.id = "sf-screen-root";
    root.style.position = "relative";
    doc.body.appendChild(root);
    setMount(root);
    // Shown once the styles are in (or after a moment), so the page never flashes unstyled.
    void Promise.race([Promise.all(loaded), new Promise((resolve) => window.setTimeout(resolve, 2500))]).then(() => setShown(true));
  };

  return (
    <>
      <iframe
        title="Theme preview"
        srcDoc={BLANK_PAGE}
        onLoad={setup}
        className="block origin-top-left border-0 bg-white"
        style={{ width, height, transform: `scale(${scale})`, marginLeft: left, opacity: shown ? 1 : 0, transition: "opacity 150ms" }}
      />
      {mount ? createPortal(children, mount) : null}
    </>
  );
}

/**
 * The page exactly as shoppers get it: the same `TemplateRenderer`, laid out at a fixed device width and scaled to the
 * space available. Nothing here is a mock-up, so what the merchant sees is what the storefront renders. Links and forms
 * inside never navigate; in editor mode a click selects the section or block under the pointer instead.
 */
export function ThemeFrame({ document, theme, groups, data, device = "desktop", mode = "preview", cropHeight, onSelect, onThemeTarget, onNavigate, onEditText, onEditBlocked, inspector = true, selectedSectionId, selectedBlockId, selectedPart, labelFor, zoom, resource, cardTools, elementTools, className }: ThemeFrameProps) {
  const outer = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ sectionId: string; blockId?: string; part?: string } | null>(null);
  // The text being edited in place, so a change of mode or a closed preview ends the edit cleanly.
  const endEdit = useRef<(() => void) | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  // The press that may become a drag of the element under it (see ElementBar), and the end of any press.
  const press = useRef<PressPoint | null>(null);
  useEffect(() => {
    const doc = pageRef.current?.ownerDocument;
    if (!doc) return;
    const release = () => {
      press.current = null;
    };
    doc.addEventListener("pointerup", release, true);
    doc.addEventListener("pointercancel", release, true);
    return () => {
      doc.removeEventListener("pointerup", release, true);
      doc.removeEventListener("pointercancel", release, true);
    };
  }, []);
  useEffect(() => () => endEdit.current?.(), []);
  const [available, setAvailable] = useState(0);
  const [viewport, setViewport] = useState(0);

  useEffect(() => {
    const o = outer.current;
    if (!o) return;
    const measure = () => {
      setAvailable(o.clientWidth);
      setViewport(window.innerHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(o);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // The storefront is rebuilt only when what it shows changes. Measuring (every image that loads changes the height) re-renders
  // this component, and without this each of those renders would rebuild the whole page.
  const headerGroup = groups?.header;
  const footerGroup = groups?.footer;
  const announcementGroup = groups?.announcement;
  const content = useMemo(
    () => (
      <TemplateRenderer
        document={document}
        mode={mode}
        context={{
          store: data.store,
          collections: data.collections,
          collectionProducts: data.collectionProducts,
          resource,
          theme: theme ?? undefined,
          groupHeader: headerGroup ?? undefined,
          groupFooter: footerGroup ?? undefined,
          groupAnnouncement: announcementGroup ?? undefined,
        }}
      />
    ),
    [document, mode, data, resource, theme, headerGroup, footerGroup, announcementGroup],
  );

  const width = DEVICE_WIDTH[device];
  const fit = available > 0 ? Math.min(1, available / width) : 1;
  const scale = zoom ? Math.max(0.25, Math.min(2, zoom)) : fit;
  const editing = mode === "editor";
  const inspecting = editing && inspector;
  // With a product card picked, the card carries the border (and the + bar) instead of the whole section around it.
  const selected: Pick | null = selectedSectionId && !cardTools ? { sectionId: selectedSectionId, blockId: selectedBlockId ?? undefined, part: selectedPart ?? undefined } : null;

  const handleClick = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement;
    // Nothing in a preview may navigate away or submit.
    if (target.closest("a, button, form, input, select, textarea, summary")) event.preventDefault();
    if (target.closest("[data-sf-inline-editing]")) return;
    // A plain preview follows links when its owner handles them (a theme preview walked page by page); nothing is selected.
    if (!editing) {
      const href = target.closest("a")?.getAttribute("href");
      if (href && onNavigate) onNavigate(href);
      return;
    }
    if (!onSelect) return;
    // Inspector off: browse like the live store. Links open their page; buttons do what they do; nothing is selected.
    if (!inspector) {
      const href = target.closest("a")?.getAttribute("href");
      if (href && onNavigate) onNavigate(href);
      return;
    }
    // The bag drawer and a card's Add to bag button stand for a theme-wide setting, not for a section: open that setting instead.
    const themeTarget = themeTargetAt(target);
    if (themeTarget && onThemeTarget) return onThemeTarget(themeTarget);
    const section = target.closest<HTMLElement>("[data-sf-section]");
    if (!section) return;
    const block = target.closest<HTMLElement>("[data-sf-block]");
    // The logo, search, account, cart or wishlist of a header: selected on its own, not as the whole header.
    const partKey = target.closest<HTMLElement>("[data-sf-part]")?.dataset.sfPart;
    if (!block && isHeaderPart(partKey) && section.contains(target.closest("[data-sf-part]"))) {
      onSelect({ sectionId: section.dataset.sfSection!, part: partKey, texts: [] });
      return;
    }
    const texts: string[] = [];
    // Platform branding (the footer's "Powered by") is not a setting: a click on it selects the section but points at no text.
    if (target.closest("[data-sf-locked]")) {
      onSelect({ sectionId: section.dataset.sfSection!, blockId: block?.dataset.sfBlock, texts });
      return;
    }
    for (let el: HTMLElement | null = target.closest<HTMLElement>(TEXT_TAGS); el && texts.length < 4 && section.contains(el); el = el.parentElement?.closest<HTMLElement>(TEXT_TAGS) ?? null) {
      const t = el.textContent?.trim();
      if (t) texts.push(t.slice(0, 600));
    }
    const card = block ? null : target.closest<HTMLElement>("[data-sf-card]");
    const cardIndex = card && section.contains(card) ? Array.from(section.querySelectorAll("[data-sf-card]")).indexOf(card) : -1;
    onSelect({ sectionId: section.dataset.sfSection!, blockId: block?.dataset.sfBlock, texts, image: imageSource(target.closest("img")), text: textUnderPointer(event, target), card: cardIndex >= 0 ? cardIndex : undefined, product: cardIndex >= 0 ? card?.dataset.sfProduct : undefined, collection: cardIndex >= 0 ? card?.dataset.sfCollection : undefined });
  };

  /** A press on an element selects it at once and may turn into a drag of it (the overlay watches the pointer move). */
  const handlePointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || !onSelect) return;
    const target = event.target as HTMLElement;
    const section = target.closest<HTMLElement>("[data-sf-section]");
    if (!section || target.closest("[data-sf-inline-editing], [data-sf-locked]")) return;
    const block = target.closest<HTMLElement>("[data-sf-block]");
    const sectionId = section.dataset.sfSection!;
    const blockId = block?.dataset.sfBlock;
    const partKey = target.closest<HTMLElement>("[data-sf-part]")?.dataset.sfPart;
    const part = !blockId && isHeaderPart(partKey) ? partKey : undefined;
    press.current = { x: event.clientX, y: event.clientY, target };
    if (sectionId !== selectedSectionId || (blockId ?? null) !== (selectedBlockId ?? null) || (part ?? null) !== (selectedPart ?? null)) onSelect({ sectionId, blockId, part, texts: [] });
  };

  /** Right-click: selects what is under the pointer and opens its menu (move, duplicate, copy, paste, styles, lock, remove). */
  const handleContextMenu = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement;
    const section = target.closest<HTMLElement>("[data-sf-section]");
    if (!section || !onSelect) return;
    event.preventDefault();
    const block = target.closest<HTMLElement>("[data-sf-block]");
    onSelect({ sectionId: section.dataset.sfSection!, blockId: block?.dataset.sfBlock, texts: [] });
    setMenu({ x: event.clientX, y: event.clientY });
  };

  /** Double-click on text: edit it right there. Enter keeps it, Escape puts the old words back. */
  const handleDoubleClick = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement;
    // Double-click on a picture of the selected element: open its upload control.
    if (target.closest("img") && elementTools && elementTools.images.length > 0 && !elementTools.disabled && !elementTools.locked) {
      event.preventDefault();
      elementTools.onOpenImages();
      return;
    }
    if (!onEditText || target.closest("[data-sf-inline-editing], [data-sf-locked]")) return;
    const node = textNodeUnderPointer(event, target);
    const element = node?.parentElement;
    const section = element?.closest<HTMLElement>("[data-sf-section]");
    if (!node || !element || !section) return;
    if (!canEditInPlace(node)) {
      onEditBlocked?.();
      return;
    }
    event.preventDefault();
    endEdit.current?.();
    const blockId = element.closest<HTMLElement>("[data-sf-block]")?.dataset.sfBlock;
    endEdit.current = beginInlineEdit(node, (result) => {
      endEdit.current = null;
      if (result) onEditText({ sectionId: section.dataset.sfSection!, blockId, original: result.original, value: result.value });
    });
  };

  const handleOver = (event: React.MouseEvent) => {
    if (!inspecting) return;
    const target = event.target as HTMLElement;
    const section = target.closest<HTMLElement>("[data-sf-section]")?.dataset.sfSection;
    const blockId = target.closest<HTMLElement>("[data-sf-block]")?.dataset.sfBlock;
    const partKey = target.closest<HTMLElement>("[data-sf-part]")?.dataset.sfPart;
    const part = !blockId && isHeaderPart(partKey) ? partKey : undefined;
    setHover((prev) => (section ? (prev?.sectionId === section && prev.blockId === blockId && prev.part === part ? prev : { sectionId: section, blockId, part }) : prev ? null : prev));
  };

  // Every frame but a gallery thumbnail is a device screen: its own window of the device's width, so the theme answers with its
  // real tablet or phone layout. Thumbnails stay cheap and in the page (they are a fixed crop of the top of the desktop page).
  const isolated = !cropHeight;
  const screenHeight = Math.min(1100, Math.max(480, viewport - 210));
  // The page is centred when it is narrower than the space (a phone or tablet at full size, or any zoomed-out page).
  const left = Math.max(0, (available - width * scale) / 2);

  const body = (
    <>
      <div
        ref={pageRef}
        onClickCapture={handleClick}
        onDoubleClick={inspecting ? handleDoubleClick : undefined}
        onContextMenu={inspecting && elementTools ? handleContextMenu : undefined}
        onPointerDownCapture={inspecting ? handlePointerDown : undefined}
        onDragStart={inspecting ? (e) => e.preventDefault() : undefined}
        onMouseOver={inspecting ? handleOver : undefined}
        onMouseLeave={inspecting ? () => setHover(null) : undefined}
        className={cn("sf-frame", !isolated && "origin-top-left")}
        style={isolated ? undefined : { width, visibility: available > 0 ? "visible" : "hidden", transform: `scale(${scale})`, marginLeft: left }}
        data-static={cropHeight ? "" : undefined}
        data-editing={inspecting || undefined}
        data-selected={selectedSectionId ?? undefined}
      >
        {content}
      </div>
      {/* A preview shows the finished page at once: the scroll reveals and entrance animations of a live storefront are switched off
          here (and every transition in a gallery thumbnail), so nothing waits to scroll into view or keeps animating. */}
      <style>{`.sf-frame [data-sf-reveal],.sf-frame [data-sf-reveal] .sf-word,.sf-frame .sf-up,.sf-frame .sf-hero-word{animation:none!important;transition:none!important;opacity:1!important;translate:none!important}.sf-frame[data-static] *{animation:none!important;transition:none!important}`}</style>
      {/* Selection and hover borders, drawn above the page (see selection-overlay.tsx). */}
      {inspecting ? <SelectionOverlay frame={pageRef} selected={selected} hover={hover} labelFor={labelFor} card={cardTools} tools={elementTools} menuAt={menu} onMenuClose={() => setMenu(null)} press={press} scale={scale} /> : null}
      {inspecting ? <style>{`.sf-frame[data-editing] [data-sf-section],.sf-frame[data-editing] [data-sf-block]{cursor:pointer}`}</style> : null}
    </>
  );

  if (isolated) {
    return (
      <div ref={outer} className={cn("relative w-full overflow-hidden", className)} style={{ height: viewport > 0 ? screenHeight : undefined, minHeight: 480 }}>
        {available > 0 ? (
          <DeviceScreen width={width} height={screenHeight / scale} scale={scale} left={left}>
            {body}
          </DeviceScreen>
        ) : null}
      </div>
    );
  }

  return (
    // A cropped frame (a gallery thumbnail) has its height from the start, so the card around it never grows or jumps as the page inside
    // is measured. Until the width is known the page would show at full size for a moment, so it stays invisible until then.
    <div ref={outer} className={cn("relative w-full overflow-hidden", className)} style={{ height: cropHeight, minHeight: cropHeight }}>
      {body}
    </div>
  );
}
